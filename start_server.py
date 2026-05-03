"""
Startup script — FastAPI backend only.
Next.js frontend is served separately via `npm run dev` inside ./frontend/
"""
import uvicorn

if __name__ == '__main__':
    print("=" * 60)
    print("  India Fraud Detection — FastAPI Backend")
    print("=" * 60)
    print("\nBackend API:  http://localhost:8001")
    print("API Docs:     http://localhost:8001/docs")
    print("\nTo start the frontend, run:  start_frontend.bat")
    print("Or start everything at once:  start_all.bat")
    print("\nPress Ctrl+C to stop\n")

    uvicorn.run(
        "main:app",
        host="0.0.0.0",
        port=8001,
        reload=True,
        reload_dirs=["."],
    )
