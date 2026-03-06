from fastapi import FastAPI, Depends, HTTPException
from contextlib import asynccontextmanager
from sqlmodel import select
from sqlalchemy.ext.asyncio import AsyncSession
from typing import List
import uuid

from database import init_db, get_session
from models import Broadcast, Invite
from services import livekit_service
from config import settings

@asynccontextmanager
async def lifespan(app: FastAPI):
    await init_db()
    yield

from fastapi.middleware.cors import CORSMiddleware

import logging
import time
from fastapi import Request



# Configure Logging
logging.basicConfig(
    level=logging.DEBUG if settings.DEBUG else logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
)
logger = logging.getLogger("api")

app = FastAPI(title="SnCStudio API", lifespan=lifespan)

@app.middleware("http")
async def log_requests(request: Request, call_next):
    start_time = time.time()
    logger.info(f"Incoming request: {request.method} {request.url}")
    try:
        response = await call_next(request)
        process_time = time.time() - start_time
        logger.info(f"Request completed: {request.method} {request.url} - Status: {response.status_code} - Time: {process_time:.4f}s")
        return response
    except Exception as e:
        logger.error(f"Request failed: {request.method} {request.url} - Error: {str(e)}")
        raise e

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Broadcasts
@app.post("/broadcasts/", response_model=Broadcast)
async def create_broadcast(broadcast: Broadcast, session: AsyncSession = Depends(get_session)):
    session.add(broadcast)
    await session.commit()
    await session.refresh(broadcast)
    return broadcast

@app.get("/broadcasts/", response_model=List[Broadcast])
async def list_broadcasts(session: AsyncSession = Depends(get_session)):
    result = await session.execute(select(Broadcast))
    return result.scalars().all()

@app.get("/broadcasts/{broadcast_id}", response_model=Broadcast)
async def get_broadcast(broadcast_id: str, session: AsyncSession = Depends(get_session)):
    broadcast = await session.get(Broadcast, broadcast_id)
    if not broadcast:
        raise HTTPException(status_code=404, detail="Broadcast not found")
    return broadcast

# Invites
@app.post("/broadcasts/{broadcast_id}/invites", response_model=Invite)
async def create_invite(broadcast_id: str, role: str = "guest", session: AsyncSession = Depends(get_session)):
    # Verify broadcast exists
    broadcast = await session.get(Broadcast, broadcast_id)
    if not broadcast:
        raise HTTPException(status_code=404, detail="Broadcast not found")
        
    invite = Invite(
        broadcast_id=broadcast_id, 
        role=role,
        token=str(uuid.uuid4()) # Simple token for MVP
    )
    session.add(invite)
    await session.commit()
    await session.refresh(invite)
    return invite

# Join / Token
@app.post("/join/{token}")
async def join_broadcast(token: str, name: str, session: AsyncSession = Depends(get_session)):
    # Find invite
    statement = select(Invite).where(Invite.token == token)
    result = await session.execute(statement)
    invite = result.scalars().first()
    
    if not invite:
        raise HTTPException(status_code=404, detail="Invalid invite token")
    
    # Generate LiveKit Token
    # Room name is the broadcast ID
    lk_token = livekit_service.create_token(
        room_name=invite.broadcast_id,
        participant_identity=f"{invite.role}-{str(uuid.uuid4())[:8]}",
        participant_name=name,
        is_publisher=(invite.role in ["host", "guest"])
    )
    
    return {"token": lk_token, "ws_url": settings.LIVEKIT_WS_URL, "role": invite.role}

# Special Host Join (bypassing invite for MVP simplicity, or autogenerating one)
@app.post("/broadcasts/{broadcast_id}/join-as-host")
async def join_as_host(broadcast_id: str, name: str, session: AsyncSession = Depends(get_session)):
    broadcast = await session.get(Broadcast, broadcast_id)
    if not broadcast:
        raise HTTPException(status_code=404, detail="Broadcast not found")
    
    lk_token = livekit_service.create_token(
        room_name=broadcast_id,
        participant_identity=f"host-{str(uuid.uuid4())[:8]}",
        participant_name=name
    )
    return {"token": lk_token, "ws_url": settings.LIVEKIT_WS_URL, "role": "host"}
