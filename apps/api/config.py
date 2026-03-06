from pydantic_settings import BaseSettings

class Settings(BaseSettings):
    DATABASE_URL: str
    LIVEKIT_API_URL: str = "http://livekit:7880"
    LIVEKIT_WS_URL: str = "ws://localhost:7880" # URL the browser connects to
    LIVEKIT_API_KEY: str
    LIVEKIT_API_SECRET: str
    DEBUG: bool = False
    
    class Config:
        env_file = ".env"

settings = Settings()
