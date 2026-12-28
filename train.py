"""python train.py <crop.csv> <crop_production.csv> <sorghum_dir> <mobilenet_no_top.h5>"""
import sys, glob, json, joblib, numpy as np, pandas as pd, tensorflow as tf
from PIL import Image
from sklearn.ensemble import RandomForestClassifier as RFC, RandomForestRegressor as RFR
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import train_test_split as split
from sklearn.preprocessing import OrdinalEncoder
crop_csv, yield_csv, weed_dir, weights = sys.argv[1:5]
m = {}
d = pd.read_csv(crop_csv)
X = d[["N","P","K","temperature","humidity","ph","rainfall"]]
a,b,c,e = split(X, d.label, test_size=.2, random_state=42, stratify=d.label)
r = RFC(100, random_state=42).fit(a,c); m["crop_accuracy"] = r.score(b,e)
joblib.dump(r, "models/crop.joblib", compress=3)

d = pd.read_csv(yield_csv).dropna()
for k in ["State_Name","District_Name","Season","Crop"]: d[k] = d[k].str.strip()
d = d[d.State_Name.isin(["Kerala","Karnataka","Tamil Nadu"]) & (d.Area > 0)]
d["y"] = d.Production / d.Area
d = d[d.y <= d.groupby("Crop").y.transform("quantile", .99)]
cats = ["District_Name","Season","Crop"]
enc = OrdinalEncoder().fit(d[cats])
X = np.column_stack([enc.transform(d[cats]), d.Crop_Year, np.log(d.Area)])
a,b,c,e = split(X, np.log1p(d.y), test_size=.2, random_state=42)
r = RFR(60, min_samples_leaf=2, random_state=42, n_jobs=-1).fit(a,c); m["yield_r2_log"] = r.score(b,e)
joblib.dump({"model": r, "enc": enc, "combos": set(map(tuple, d[cats].values))}, "models/yield.joblib", compress=3)

base = tf.keras.applications.MobileNetV2((224,224,3), include_top=False, weights=None, pooling="avg")
base.load_weights(weights); base.save("models/mobilenet.keras")
def feats(part):
    fs = [(f, i) for i, cls in enumerate(["Class0_Sorghum","Class1_Grass","Class2_BroadLeafWeed"]) for f in glob.glob(f"{weed_dir}/{part}/{cls}/*")]
    load = lambda f: np.asarray(Image.open(f).convert("RGB").resize((224,224)), "float32")/127.5-1
    X = [base(np.stack([load(f) for f,_ in fs[j:j+16]]), training=False).numpy() for j in range(0, len(fs), 16)]
    return np.vstack(X), np.array([i for _,i in fs])
a,c = feats("Train"); b,e = feats("Test")
r = LogisticRegression(C=.1, max_iter=3000).fit(a,c); m["weed_accuracy"] = r.score(b,e)
joblib.dump(r, "models/weed.joblib")
json.dump({k: round(float(v),4) for k,v in m.items()}, open("models/metrics.json","w")); print(m)
