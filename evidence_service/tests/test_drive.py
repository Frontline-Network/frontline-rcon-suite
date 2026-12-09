from evidence_service.drive import Drive


def test_upload_initialization_supplies_origin_to_google(monkeypatch):
    requests = []
    class Response:
        status_code = 200
        headers = {'Location': 'https://www.googleapis.com/upload/drive/v3/files?upload_id=test'}
    monkeypatch.setattr('evidence_service.drive.httpx.patch', lambda *args, **kwargs: (requests.append((args, kwargs)) or Response()))
    drive = Drive(lambda: 'unused')
    monkeypatch.setattr(drive, 'token', lambda: 'fixture')
    drive.resume('file', 'image/png', 123, origin='https://rcon3.fln.gg')
    drive.resume('other', 'video/mp4', 456)
    assert requests[0][1]['headers']['Origin'] == 'https://rcon3.fln.gg'
    assert requests[0][1]['headers']['X-Upload-Content-Length'] == '123'
    assert 'Origin' not in requests[1][1]['headers']
