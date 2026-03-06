import uuid
from datetime import datetime
from typing import Optional, List
from sqlmodel import Field, SQLModel, Relationship

class Broadcast(SQLModel, table=True):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()), primary_key=True)
    title: str
    status: str = Field(default="idle") # idle, active, finished
    created_at: datetime = Field(default_factory=datetime.utcnow)
    
    invites: List["Invite"] = Relationship(back_populates="broadcast")

class Invite(SQLModel, table=True):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()), primary_key=True)
    broadcast_id: str = Field(foreign_key="broadcast.id")
    role: str = Field(default="guest") # guest, host
    token: str # The access token for the URL, NOT the LiveKit token
    expires_at: Optional[datetime] = None
    
    broadcast: Optional[Broadcast] = Relationship(back_populates="invites")
