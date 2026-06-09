from fastapi import WebSocket


class ConnectionManager:
    def __init__(self) -> None:
        self.active: dict[str, list[WebSocket]] = {}

    async def connect(self, export_id: str, websocket: WebSocket) -> None:
        await websocket.accept()
        self.active.setdefault(export_id, []).append(websocket)

    def disconnect(self, export_id: str, websocket: WebSocket) -> None:
        sockets = self.active.get(export_id, [])
        if websocket in sockets:
            sockets.remove(websocket)

    async def broadcast(self, export_id: str, payload: dict) -> None:
        for websocket in list(self.active.get(export_id, [])):
            await websocket.send_json(payload)


manager = ConnectionManager()
