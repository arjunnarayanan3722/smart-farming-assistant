import os, re, json, secrets, sqlite3, contextlib, datetime as dt
from flask import Flask, request, session, jsonify, send_from_directory
from werkzeug.security import generate_password_hash, check_password_hash
"""Loads the trained models and makes predictions."""
import joblib, numpy as np
from PIL import Image

class Bad(Exception): pass

crop_m = joblib.load("models/crop.joblib"); yld = joblib.load("models/yield.joblib"); weed_m = joblib.load("models/weed.joblib")
cnn = None

def predict_crop(b):
    try:
        row = np.asarray([[float(b[k]) for k in crop_m.feature_names_in_]], dtype=float)
    except (KeyError, TypeError, ValueError):
        raise Bad("Enter valid numeric values for all soil and climate fields.")
    p = crop_m.predict_proba(row)[0]
    return dict(ok=True, result=[{"name": str(crop_m.classes_[i]).title(), "probability": round(float(p[i])*100), "note": "Ranked by the trained model from your soil and climate values."} for i in p.argsort()[::-1][:3]])

def predict_yield(b):
    dist = {"Belagavi":"BELGAUM","Mysuru":"MYSORE"}.get(b["district"], b["district"].upper())
    crop = {"Cotton":"Cotton(lint)"}.get(b["crop"], b["crop"])
    season = {"Zaid":"Summer"}.get(b["season"], b["season"])
    find = lambda col, v: next((c for c in yld["enc"].categories_[col] if c.lower().strip() == v.lower()), v)
    dist, crop = find(0, dist), find(2, crop)
    have = sorted(s for x, s, c in yld["combos"] if x == dist and c == crop)
    if not have:
        grown = {c.strip().lower() for x, _, c in yld["combos"] if x == dist}
        ok = [n for n in ("Rice","Wheat","Maize","Coconut","Sugarcane","Cotton") if ("cotton(lint)" if n == "Cotton" else n.lower()) in grown]
        raise Bad(f"The data has no {b['crop']} records for {b['district']}, so it can't be forecast. Try: {', '.join(ok)}.")
    if season not in have:
        alt = {"Kharif":"Autumn","Rabi":"Winter"}.get(season)
        season = alt if alt in have else "Whole Year" if "Whole Year" in have else have[0]
    area = float(b["area"])
    X = np.column_stack([yld["enc"].transform(np.array([[dist, season, crop]], dtype=object)), [int(b["year"])], [np.log(area)]])
    y = float(np.expm1(yld["model"].predict(X)[0])); unit = "tonnes"
    if b["crop"] == "Cotton": y *= .17   # dataset counts 170 kg bales
    if b["crop"] == "Coconut": unit = "nuts"
    return dict(ok=True, yieldPerHa=round(y,2), total=round(y*area,2), unit=unit, season=season)

def predict_weed(file):
    global cnn
    try:
        im = Image.open(file); assert im.format in ("JPEG","PNG","WEBP")
        a = np.asarray(im.convert("RGB").resize((224,224)), "float32")/127.5 - 1
    except Exception: raise Bad("Upload a valid JPG, PNG or WebP image.")
    if cnn is None:
        try:
            import tensorflow as tf
            cnn = tf.keras.models.load_model("models/mobilenet.keras")
        except ModuleNotFoundError:
            os.environ.setdefault("KERAS_BACKEND", "jax")
            import keras
            cnn = keras.models.load_model("models/mobilenet.keras")
    p = weed_m.predict_proba(np.asarray(cnn(a[None], training=False)))[0]; i = int(p.argmax())
    label, advice = [("Healthy Crop (Sorghum)","No weed detected. Continue your normal schedule."), ("Grassy Weed","Inspect field borders and apply selective spot control."), ("Broadleaf Weed","Remove by hoeing before it flowers.")][i]
    if p[i] < .6: advice = "Low confidence - retake a close, well-lit photo. " + advice
    return dict(ok=True, label=label, confidence=round(float(p[i])*100), advice=advice)


ADMIN_USER = os.environ.get("ADMIN_USER", "admin")
ADMIN_HASH = generate_password_hash(os.environ.get("ADMIN_PASSWORD", "arjun@123"))
app = Flask(__name__, static_folder=None)
app.config.update(MAX_CONTENT_LENGTH=6*1024*1024, SESSION_COOKIE_SAMESITE="Lax")
if not os.path.exists(".secret"): open(".secret","w").write(secrets.token_hex(32))
app.secret_key = open(".secret").read()

def seed_tools():
    js = open("frontend/js/tools-data.js", encoding="utf8").read()
    js = js[js.index("= [")+2 : js.rindex("]")+1]
    return json.loads(re.sub(r'([{,]\s*)(\w+):', r'\1"\2":', js))

def fresh():
    return {"tools": seed_tools(), "orders": [], "bookings": [], "farmers": []}

@contextlib.contextmanager
def db():
    c = sqlite3.connect("farm.db", timeout=10, isolation_level=None)
    try:
        c.execute("create table if not exists s(v text)")
        c.execute("begin immediate")
        row = c.execute("select v from s").fetchone()
        d = json.loads(row[0]) if row else fresh()
        yield d
        c.execute("delete from s"); c.execute("insert into s values(?)", (json.dumps(d),)); c.execute("commit")
    finally:
        c.close()

@app.errorhandler(Bad)
def bad(e): return jsonify(ok=False, message=str(e)), 400

def clean(x):  # the front end uses innerHTML, so strip markup characters
    if isinstance(x, str): return re.sub(r'[<>"`]', "", x)[:500]
    if isinstance(x, list): return [clean(i) for i in x]
    if isinstance(x, dict): return {k: clean(v) for k, v in x.items()}
    return x
def body(): return clean(request.get_json(silent=True) or {})
def me(admin=False):
    u = session.get("user")
    if not u or (admin and u["role"] != "admin"): raise Bad("Not authorised. Please sign in.")
    return u

@app.before_request
def csrf():
    if request.method != "GET" and request.headers.get("X-SFA") != "1": raise Bad("Bad request.")

@app.post("/api/login")
def login():
    b = body(); ident = str(b.get("email","")).strip().lower()
    pw = str((request.json or {}).get("password") or "")
    if b.get("role") == "admin":
        if ident != ADMIN_USER or not check_password_hash(ADMIN_HASH, pw): raise Bad("Wrong admin username or password.")
        u = {"name": "Store Admin", "email": ident, "role": "admin"}
    else:
        with db() as d: f = next((f for f in d["farmers"] if f["email"] == ident), None)
        if not f or not f.get("pw") or not check_password_hash(f["pw"], pw): raise Bad("Wrong email or password. New here? Register first.")
        if not f["active"]: raise Bad("This farmer account is inactive. Ask the admin.")
        u = {"name": f["name"], "email": ident, "role": "farmer"}
    session["user"] = u
    return jsonify(ok=True, session=u)

def pub(f): return {k: v for k, v in f.items() if k != "pw"}

@app.post("/api/register")
def register():
    b = body(); pw = str((request.json or {}).get("password") or "")
    name, email, phone, village = (str(b.get(k,"")).strip() for k in ("name","email","phone","village"))
    email = email.lower()
    if not name or not village or not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", email) or not re.fullmatch(r"\d{10}", phone): raise Bad("Enter your name, village, a valid email and a 10-digit phone number.")
    if len(pw) < 6: raise Bad("Password must be at least 6 characters.")
    with db() as d:
        f = next((f for f in d["farmers"] if f["email"] == email), None)
        if f and f.get("pw"): raise Bad("This email is already registered. Please sign in.")
        if f and f["phone"] != phone: raise Bad("The admin added this email. Use the phone number the admin entered.")
        if not f:
            n = max([int(x["id"][3:]) for x in d["farmers"]] or [100]) + 1
            f = {"id": f"FM-{n}", "name": name, "email": email, "phone": phone, "village": village, "active": True}
            d["farmers"].insert(0, f)
        f["pw"] = generate_password_hash(pw)
    return jsonify(ok=True)
@app.post("/api/logout")
def logout(): session.clear(); return jsonify(ok=True)
@app.get("/api/me")
def whoami(): return jsonify(session=session.get("user"))

@app.route("/api/tools", methods=["GET","PUT"])
def tools():
    if request.method == "PUT": me(True)
    with db() as d:
        if request.method == "PUT": d["tools"] = body()["list"]
        return jsonify(d["tools"])
@app.route("/api/farmers", methods=["GET","POST","PUT"])
def farmers():
    me(True)
    with db() as d:
        if request.method == "PUT":
            old = {f["id"]: f.get("pw") for f in d["farmers"]}
            d["farmers"] = [{**pub(f), **({"pw": old[f["id"]]} if old.get(f["id"]) else {})} for f in body()["list"]]
        if request.method == "POST":
            b = body(); email = b.get("email","").strip().lower()
            if any(f["email"] == email for f in d["farmers"]): raise Bad("A farmer with this email already exists.")
            n = max([int(f["id"][3:]) for f in d["farmers"]] or [100]) + 1
            f = {**{k: b.get(k,"").strip() for k in ("name","phone","village")}, "id": f"FM-{n}", "email": email, "active": True}
            d["farmers"].insert(0, f); return jsonify(ok=True, farmer=f)
        return jsonify([pub(f) for f in d["farmers"]])
@app.post("/api/reset")
def reset():
    me(True)
    with db() as d: d.update({k: v for k, v in fresh().items() if k != "farmers"})
    return jsonify(ok=True)

def tool(d, i):
    t = next((t for t in d["tools"] if t["id"] == i), None)
    if not t: raise Bad("Item not found.")
    return t
def days(b): 
    s = dt.date.fromisoformat(b["startDate"])
    return {str(s + dt.timedelta(i)) for i in range(int(b["days"]))}
def now(): return dt.datetime.now(dt.timezone.utc).isoformat()
def nid(p, rows): return f"{p}-{max([int(r['id'][3:]) for r in rows] or [1000]) + 1}"

@app.route("/api/orders", methods=["GET","POST"])
def orders():
    u = me()
    with db() as d:
        if request.method == "GET":
            return jsonify([o for o in d["orders"] if u["role"] == "admin" or o["farmerEmail"] == u["email"]])
        b = body(); items = []
        if not b.get("items"): raise Bad("Your cart is empty.")
        for i in b["items"]:
            t = tool(d, i["toolId"]); q = int(i["qty"])
            if t["mode"] == "book" or q < 1 or q > t["stock"]: raise Bad(f"Insufficient stock for {t['name']}.")
            t["stock"] -= q
            items.append({"toolId": t["id"], "name": t["name"], "price": t["price"], "qty": q, "lineTotal": q*t["price"]})
        sub = sum(i["lineTotal"] for i in items); fee = 0 if sub > 2000 else 120
        c = b["details"]
        o = {"id": nid("OD", d["orders"]), "farmerEmail": u["email"], "date": now(), "items": items, "subtotal": sub, "deliveryCharge": fee, "total": sub+fee,
             "paymentMethod": c.get("paymentMethod"), "customer": {k: c.get(k) for k in ("name","phone","address","village","district","state","pincode")}, "status": "Placed"}
        d["orders"].insert(0, o); return jsonify(ok=True, order=o)

@app.route("/api/bookings", methods=["GET","POST"])
def bookings():
    u = me()
    with db() as d:
        if request.method == "GET":  # others' bookings are reduced to the blocked dates
            return jsonify([x if u["role"] == "admin" or x["farmerEmail"] == u["email"] else {k: x[k] for k in ("id","toolId","startDate","days","status")} for x in d["bookings"]])
        b = body(); t = tool(d, b["toolId"]); n = int(b["days"])
        if t["mode"] == "buy" or t["stock"] <= 0 or not 1 <= n <= 60: raise Bad("Equipment is not available for booking.")
        if any(x["toolId"] == t["id"] and x["status"] in ("Pending","Approved") and days(x) & days(b) for x in d["bookings"]): raise Bad("One or more selected dates are already booked.")
        rent = t["rentPerDay"]*n; dep = round(rent*.2); fee = 250 if b.get("deliveryOption") == "Delivery" else 0
        x = {"id": nid("BK", d["bookings"]), "farmerEmail": u["email"], "toolId": t["id"], "toolName": t["name"], "date": now(), "startDate": b["startDate"], "days": n,
             "deliveryOption": b.get("deliveryOption"), "address": b.get("address"), "rentPerDay": t["rentPerDay"], "rentSubtotal": rent, "deposit": dep, "deliveryFee": fee, "total": rent+dep+fee, "status": "Pending", "rejectReason": ""}
        d["bookings"].insert(0, x); return jsonify(ok=True, booking=x)

@app.put("/api/<kind>/<i>/status")
def status(kind, i):
    u = me(); b = body(); s = b.get("status")
    if kind not in ("orders","bookings"): raise Bad("Unknown.")
    with db() as d:
        x = next((x for x in d[kind] if x["id"] == i), None)
        if not x or (u["role"] != "admin" and (x["farmerEmail"] != u["email"] or s != "Cancelled" or x["status"] not in ("Placed","Pending","Approved"))): raise Bad("Not allowed.")
        old = x["status"]
        if old in ("Cancelled","Rejected","Completed"): raise Bad("This record is already closed.")
        def move(tid, q):
            for t in d["tools"]:
                if t["id"] == tid:
                    if t["stock"] + q < 0: raise Bad("No stock available.")
                    t["stock"] += q
        if kind == "orders":
            if s == "Cancelled":
                for it in x["items"]: move(it["toolId"], it["qty"])
        else:
            if s == "Approved" and old != s:
                if any(y is not x and y["toolId"] == x["toolId"] and y["status"] == "Approved" and days(x) & days(y) for y in d[kind]): raise Bad("Date clash with another approved booking.")
                move(x["toolId"], -1)
            elif old == "Approved" and s in ("Cancelled","Rejected","Completed"): move(x["toolId"], 1)
            if s == "Rejected": x["rejectReason"] = b.get("reason") or "Rejected by admin"
        x["status"] = s
    return jsonify(ok=True)

@app.post("/api/predict/crop")
def p_crop(): me(); return jsonify(predict_crop(body()))
@app.post("/api/predict/yield")
def p_yield(): me(); return jsonify(predict_yield(body()))
@app.post("/api/predict/weed")
def p_weed(): me(); return jsonify(predict_weed(request.files.get("image")))

@app.get("/")
@app.get("/<path:f>")
def site(f="index.html"): return send_from_directory("frontend", f)

if __name__ == "__main__": app.run(port=5000)
