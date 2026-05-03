import torch, requests
print("=" * 40)
print("Full System Health Check")
print("=" * 40)

# 1. GPU
try:
    gpu = torch.cuda.is_available()
    name = torch.cuda.get_device_name(0) if gpu else "N/A"
    print(f"GPU        : {'OK - ' + name if gpu else 'CPU only'}")
except:
    print("GPU        : FAIL")

# 2. Redis
try:
    import redis
    r = redis.Redis(host='localhost', port=6379)
    r.ping()
    print("Redis      : OK")
except:
    print("Redis      : FAIL - start Memurai from Start Menu")
    
# 3. PostgreSQL
try:
    import psycopg2
    conn = psycopg2.connect(
        host="localhost", database="fraud_db",
        user="fraud_user", password="pass123")
    conn.close()
    print("PostgreSQL : OK")
except Exception as e:
    print(f"PostgreSQL : FAIL - {e}")

# 4. Ollama
try:
    r = requests.get("http://localhost:11434", timeout=5)
    print("Ollama     : OK")
except:
    print("Ollama     : FAIL - open Ollama from Start Menu")

# 5. API
try:
    r = requests.get("http://localhost:8000/health", timeout=5)
    print(f"Fraud API  : OK - {r.json()}")
except:
    print("Fraud API  : FAIL - run: uvicorn main:app --reload --port 8000")
    
# 6. Models
import os
models = ['preprocessor.pkl','isolation_forest.pkl',
          'xgboost_fraud.json','graph_model.pkl']
for m in models:
    path = f'C:/fraud_detect/models/{m}'
    status = "OK" if os.path.exists(path) else "MISSING"
    print(f"Model {m[:20]:20}: {status}")

print("=" * 40)
print("Visit http://localhost:8000/docs for API documentation")