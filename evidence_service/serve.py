"""Initialize the additive broker schema before accepting HTTP requests."""
import uvicorn

from evidence_service.main import app, initialize


def main():
    initialize(app)
    uvicorn.run(app, host='0.0.0.0', port=8080, access_log=False)


if __name__ == '__main__':
    main()
