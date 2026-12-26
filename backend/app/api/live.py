"""Single-worker change notifications. Never send records over this channel."""
import asyncio
import secrets
import time
from fastapi import APIRouter, Depends, WebSocket, WebSocketDisconnect
from app.api.dependencies import get_current_profile
from app.core.config import get_cors_origins

router = APIRouter(prefix="/api/v1/live")
passes = {}
listeners = set()


@router.post("")
async def issue(user=Depends(get_current_profile)):
    now = time.monotonic()
    for key in list(passes):
        if passes[key] <= now:
            del passes[key]
    token = secrets.token_urlsafe(32)
    passes[token] = now + 20
    return {"ticket": token}


def changed():
    for event in listeners:
        event.set()


@router.websocket("")
async def stream(socket: WebSocket):
    if socket.headers.get("origin") not in get_cors_origins():
        await socket.close(code=1008)
        return
    await socket.accept()
    event = asyncio.Event()
    try:
        token = await asyncio.wait_for(socket.receive_text(), 8)
        if passes.pop(token, 0) <= time.monotonic():
            await socket.close(code=1008)
            return
        listeners.add(event)
        for _ in range(60):
            try:
                await asyncio.wait_for(event.wait(), 15)
                event.clear()
                await socket.send_text("refresh")
            except asyncio.TimeoutError:
                await socket.send_text("ping")
        await socket.close()
    except (WebSocketDisconnect, asyncio.TimeoutError, OSError):
        pass
    finally:
        listeners.discard(event)
