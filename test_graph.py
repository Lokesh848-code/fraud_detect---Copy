import requests
import json

# Load test user
with open('data/simulated_50_users.json', 'r') as f:
    users = json.load(f)

user = users[0]
print(f'Testing with user: {user["user_id"]} (base_risk: {user["base_risk"]:.3f})')

# Create test transaction
test_data = {
    'user_id': user['user_id'],
    'card_id': user['card_id'],
    'TransactionAmt_INR': user['avg_30d'] * 1.2,
    'avg_30d': user['avg_30d'],
    'hour_IST': 14,
    'spike_ratio': 1.2,
    'card4': user['card4'],
    'card6': user['card6'],
    'P_emaildomain': 'gmail.com',
    'ProductCD': 'W'
}

print('Sending transaction data...')
response = requests.post('http://localhost:8001/analyze-transaction', json=test_data, timeout=10)

if response.status_code == 200:
    result = response.json()
    print('✅ Graph score:', result.get('graph_score', 'N/A'))
    print('✅ Risk score:', result.get('risk_score', 'N/A'))
    print('✅ Action:', result.get('action', 'N/A'))
    print('✅ Rules fired:', result.get('rules_fired', []))
else:
    print('❌ Error:', response.status_code, response.text)