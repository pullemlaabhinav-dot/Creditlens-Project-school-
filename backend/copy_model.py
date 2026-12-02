"""
Script to copy the uploaded model_package.joblib into the artifacts directory.
Run this ONCE after setup if you want to use the pre-trained model.
"""
import shutil
import os

src = r"C:\Users\Home\.gemini\antigravity\brain\184576d0-9730-4a5e-a005-33a71f6a0657\.user_uploaded\media_1796014536148_23b11c8d.joblib"
dst = os.path.join(os.path.dirname(__file__), "artifacts", "model_package.joblib")

os.makedirs(os.path.dirname(dst), exist_ok=True)

if os.path.exists(src):
    shutil.copy2(src, dst)
    print(f"✅ Model copied to {dst}")
else:
    print(f"❌ Source not found: {src}")
    print("Run ml/train.py instead to train a new model.")
