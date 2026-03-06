import time
from livekit import api
from config import settings

def create_token(room_name: str, participant_identity: str, participant_name: str, is_publisher: bool = True) -> str:
    token = api.AccessToken(
        settings.LIVEKIT_API_KEY, 
        settings.LIVEKIT_API_SECRET
    )
    
    token.with_identity(participant_identity) \
        .with_name(participant_name) \
        .with_grants(api.VideoGrants(
            room_join=True,
            room=room_name,
            can_publish=is_publisher,
            can_subscribe=True,
        ))
        
    return token.to_jwt()
