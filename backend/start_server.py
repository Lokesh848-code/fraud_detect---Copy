"""
Startup script — FastAPI backend only.
Next.js frontend is served separately. From the repository root, use `npm run dev`
to start both services together.
"""
import uvicorn

if __name__ == '__main__':
    print("=" * 60)
    print("  India Fraud Detection — FastAPI Backend")
    print("=" * 60)
    print("\nBackend API:  http://localhost:8001")
    print("API Docs:     http://localhost:8001/docs")
    print("\nFrom the repository root, run: npm run dev")
    print("\nPress Ctrl+C to stop\n")

    uvicorn.run(
        "main:app",
        host="0.0.0.0",
        port=8001,
        reload=True,
        reload_dirs=["."],
    )
