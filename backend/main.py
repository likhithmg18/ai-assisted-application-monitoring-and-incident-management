
import hashlib
import secrets
import time
from datetime import datetime, timedelta, timezone
from typing import Literal

from fastapi import (
    FastAPI,
    HTTPException,
    Depends,
    Cookie,
    Response,
    Query,
    Request,
)
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import OAuth2PasswordRequestForm, OAuth2PasswordBearer
from pydantic import BaseModel, Field, EmailStr
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from prometheus_fastapi_instrumentator import Instrumentator

import models
from database import engine, get_db
from logging_config import setup_logging, app_logger
from ai_service import analyze_logs
from auth import (
    hash_password,
    verify_password,
    create_access_token,
    create_refresh_token,
    decode_access_token,
    decode_refresh_token,
    REFRESH_TOKEN_EXPIRE_DAYS,
)


# ==============================
# INITIALIZE FASTAPI
# ==============================

app = FastAPI(
    title="AI Incident Management System",
    description="Application Monitoring and Incident Management API",
    version="1.0.0",
)


# ==============================
# APPLICATION LOGGING
# ==============================

setup_logging()


@app.middleware("http")
async def log_requests(request: Request, call_next):
    start_time = time.perf_counter()

    try:
        response = await call_next(request)
        duration = time.perf_counter() - start_time

        if response.status_code >= 500:
            app_logger.error(
                "%s %s | Status: %s | Duration: %.4f seconds",
                request.method,
                request.url.path,
                response.status_code,
                duration,
            )

        elif response.status_code >= 400:
            app_logger.warning(
                "%s %s | Status: %s | Duration: %.4f seconds",
                request.method,
                request.url.path,
                response.status_code,
                duration,
            )

        else:
            app_logger.info(
                "%s %s | Status: %s | Duration: %.4f seconds",
                request.method,
                request.url.path,
                response.status_code,
                duration,
            )

        return response

    except Exception:
        duration = time.perf_counter() - start_time

        app_logger.exception(
            "%s %s | Unhandled exception | Duration: %.4f seconds",
            request.method,
            request.url.path,
            duration,
        )

        raise


# ==============================
# PROMETHEUS METRICS
# ==============================

instrumentator = Instrumentator()

instrumentator.instrument(app).expose(
    app,
    endpoint="/metrics",
    include_in_schema=True,
)


# ==============================
# CORS CONFIGURATION
# ==============================

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ==============================
# CREATE DATABASE TABLES
# ==============================

models.Base.metadata.create_all(bind=engine)


# ==============================
# OAUTH2 CONFIGURATION
# ==============================

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="login")


# ==============================
# REFRESH TOKEN HELPERS
# ==============================

def hash_refresh_token(token: str) -> str:
    """Return a SHA-256 hash of a refresh token for database storage."""
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def set_refresh_cookie(response: Response, token: str) -> None:
    """Set the refresh token in an HttpOnly cookie for local development."""
    response.set_cookie(
        key="refresh_token",
        value=token,
        httponly=True,
        secure=False,
        samesite="lax",
        max_age=REFRESH_TOKEN_EXPIRE_DAYS * 24 * 60 * 60,
        path="/",
    )


# ==============================
# USER REGISTRATION REQUEST MODEL
# ==============================

class UserRegister(BaseModel):
    username: str = Field(min_length=3, max_length=100)
    email: EmailStr
    password: str = Field(min_length=8)


# ==============================
# INCIDENT REQUEST MODEL
# ==============================

class IncidentCreate(BaseModel):
    title: str = Field(min_length=3, max_length=200)
    description: str = Field(min_length=5)
    severity: Literal["LOW", "MEDIUM", "HIGH", "CRITICAL"]
    status: Literal["OPEN", "IN_PROGRESS", "RESOLVED"] = "OPEN"


# ==============================
# AI LOG ANALYSIS REQUEST MODEL
# ==============================

class LogAnalysisRequest(BaseModel):
    logs: str = Field(min_length=1, max_length=30000)


# ==============================
# INCIDENT RESPONSE MODEL
# ==============================

class IncidentResponse(BaseModel):
    id: int
    title: str
    description: str
    severity: str
    status: str
    created_at: datetime

    model_config = {"from_attributes": True}


class IncidentListResponse(BaseModel):
    total_incidents: int
    incidents: list[IncidentResponse]


# ==============================
# USER RESPONSE MODEL
# ==============================

class UserResponse(BaseModel):
    id: int
    username: str
    email: str
    role: str
    created_at: datetime

    model_config = {"from_attributes": True}


# ==============================
# GET CURRENT LOGGED-IN USER
# ==============================

def get_current_user(
    token: str = Depends(oauth2_scheme),
    db: Session = Depends(get_db),
):
    payload = decode_access_token(token)

    if payload is None:
        raise HTTPException(
            status_code=401,
            detail="Invalid or expired token",
            headers={"WWW-Authenticate": "Bearer"},
        )

    user_id = payload.get("sub")

    try:
        user_id = int(user_id)
    except (TypeError, ValueError):
        raise HTTPException(
            status_code=401,
            detail="Invalid token subject",
            headers={"WWW-Authenticate": "Bearer"},
        )

    user = db.query(models.User).filter(
        models.User.id == user_id
    ).first()

    if user is None:
        raise HTTPException(
            status_code=401,
            detail="User not found",
            headers={"WWW-Authenticate": "Bearer"},
        )

    return user


# ==============================
# ADMIN ROLE VERIFICATION
# ==============================

def get_admin_user(
    current_user: models.User = Depends(get_current_user),
):
    if current_user.role != "ADMIN":
        raise HTTPException(
            status_code=403,
            detail="Admin access required",
        )

    return current_user


# ==============================
# USER REGISTRATION API
# ==============================

@app.post("/register", response_model=UserResponse, status_code=201)
def register_user(
    user: UserRegister,
    db: Session = Depends(get_db),
):
    existing_username = db.query(models.User).filter(
        models.User.username == user.username
    ).first()

    if existing_username:
        raise HTTPException(
            status_code=409,
            detail="Username already exists",
        )

    existing_email = db.query(models.User).filter(
        models.User.email == user.email
    ).first()

    if existing_email:
        raise HTTPException(
            status_code=409,
            detail="Email already registered",
        )

    hashed_password = hash_password(user.password)

    new_user = models.User(
        username=user.username,
        email=user.email,
        hashed_password=hashed_password,
        role="EMPLOYEE",
    )

    db.add(new_user)
    db.commit()
    db.refresh(new_user)

    return new_user


# ==============================
# LOGIN API
# ==============================

@app.post("/login")
def login_user(
    response: Response,
    form_data: OAuth2PasswordRequestForm = Depends(),
    db: Session = Depends(get_db),
):
    user = db.query(models.User).filter(
        models.User.username == form_data.username
    ).first()

    if not user or not verify_password(
        form_data.password,
        user.hashed_password,
    ):
        raise HTTPException(
            status_code=401,
            detail="Invalid username or password",
            headers={"WWW-Authenticate": "Bearer"},
        )

    token_data = {
        "sub": str(user.id),
        "role": user.role,
    }

    access_token = create_access_token(data=token_data)

    refresh_token = create_refresh_token(
        data={
            **token_data,
            "jti": secrets.token_urlsafe(16),
        }
    )

    refresh_token_record = models.RefreshToken(
        user_id=user.id,
        token_hash=hash_refresh_token(refresh_token),
        expires_at=datetime.now(timezone.utc)
        + timedelta(days=REFRESH_TOKEN_EXPIRE_DAYS),
        revoked=False,
    )

    db.add(refresh_token_record)
    db.commit()

    set_refresh_cookie(response, refresh_token)

    return {
        "access_token": access_token,
        "token_type": "bearer",
        "expires_in": 30 * 60,
    }


# ==============================
# REFRESH ACCESS TOKEN API
# ==============================

@app.post("/refresh")
def refresh_access_token(
    response: Response,
    refresh_token: str | None = Cookie(default=None),
    db: Session = Depends(get_db),
):
    if not refresh_token:
        raise HTTPException(
            status_code=401,
            detail="Refresh token is missing",
        )

    payload = decode_refresh_token(refresh_token)

    if payload is None:
        raise HTTPException(
            status_code=401,
            detail="Invalid or expired refresh token",
        )

    try:
        user_id = int(payload.get("sub"))
    except (TypeError, ValueError):
        raise HTTPException(
            status_code=401,
            detail="Invalid refresh token subject",
        )

    token_hash = hash_refresh_token(refresh_token)

    stored_token = db.query(models.RefreshToken).filter(
        models.RefreshToken.token_hash == token_hash,
        models.RefreshToken.user_id == user_id,
    ).first()

    now = datetime.now(timezone.utc)

    if (
        stored_token is None
        or stored_token.revoked
        or stored_token.expires_at <= now
    ):
        raise HTTPException(
            status_code=401,
            detail="Refresh token is invalid or revoked",
        )

    user = db.query(models.User).filter(
        models.User.id == user_id
    ).first()

    if user is None:
        raise HTTPException(
            status_code=401,
            detail="User not found",
        )

    stored_token.revoked = True

    token_data = {
        "sub": str(user.id),
        "role": user.role,
    }

    new_access_token = create_access_token(data=token_data)

    new_refresh_token = create_refresh_token(
        data={
            **token_data,
            "jti": secrets.token_urlsafe(16),
        }
    )

    new_token_record = models.RefreshToken(
        user_id=user.id,
        token_hash=hash_refresh_token(new_refresh_token),
        expires_at=now + timedelta(days=REFRESH_TOKEN_EXPIRE_DAYS),
        revoked=False,
    )

    db.add(new_token_record)
    db.commit()

    set_refresh_cookie(response, new_refresh_token)

    return {
        "access_token": new_access_token,
        "token_type": "bearer",
        "expires_in": 30 * 60,
    }


# ==============================
# LOGOUT API
# ==============================

@app.post("/logout")
def logout_user(
    response: Response,
    refresh_token: str | None = Cookie(default=None),
    db: Session = Depends(get_db),
):
    if refresh_token:
        token_hash = hash_refresh_token(refresh_token)

        stored_token = db.query(models.RefreshToken).filter(
            models.RefreshToken.token_hash == token_hash
        ).first()

        if stored_token and not stored_token.revoked:
            stored_token.revoked = True
            db.commit()

    response.delete_cookie(
        key="refresh_token",
        httponly=True,
        secure=False,
        samesite="lax",
        path="/",
    )

    return {
        "message": "Logged out successfully",
    }


# ==============================
# GET LOGGED-IN USER PROFILE
# ==============================

@app.get("/users/me")
def get_my_profile(
    current_user: models.User = Depends(get_current_user),
):
    return {
        "id": current_user.id,
        "username": current_user.username,
        "email": current_user.email,
        "role": current_user.role,
    }


# ==============================
# HOME API
# ==============================

@app.get("/")
def home():
    return {
        "message": "Welcome to AI Incident Management System!"
    }


# ==============================
# BACKEND HEALTH API
# ==============================

@app.get("/health")
def health_check():
    return {
        "status": "healthy",
        "application": "AI Incident Management System",
    }


# ==============================
# DATABASE HEALTH API
# ==============================

@app.get("/health/database")
def database_health_check(
    db: Session = Depends(get_db),
):
    try:
        db.execute(text("SELECT 1"))

        return {
            "status": "healthy",
            "database": "connected",
            "message": "PostgreSQL database is responding successfully.",
        }

    except SQLAlchemyError:
        raise HTTPException(
            status_code=503,
            detail="PostgreSQL database connection failed.",
        )


# ==============================
# AI LOG ANALYSIS API
# ==============================

@app.post("/ai/analyze-logs")
async def analyze_application_logs(
    request_data: LogAnalysisRequest,
    current_user: models.User = Depends(get_current_user),
):
    app_logger.info(
        "AI log analysis requested by user_id=%s | log_characters=%s",
        current_user.id,
        len(request_data.logs),
    )

    try:
        analysis = await analyze_logs(request_data.logs)

        app_logger.info(
            "AI log analysis completed successfully for user_id=%s",
            current_user.id,
        )

        return {
            "status": "success",
            "model": "qwen2.5:3b",
            "analysis": analysis,
        }

    except RuntimeError as exc:
        app_logger.error(
            "AI service unavailable for user_id=%s: %s",
            current_user.id,
            str(exc),
        )
        raise HTTPException(
            status_code=503,
            detail="AI analysis service is currently unavailable.",
        ) from exc

    except ValueError as exc:
        app_logger.error(
            "AI analysis response invalid for user_id=%s: %s",
            current_user.id,
            str(exc),
        )
        raise HTTPException(
            status_code=502,
            detail="AI service returned an invalid analysis response.",
        ) from exc


# ==============================
# CREATE INCIDENT API
# ==============================

@app.post("/incidents", response_model=IncidentResponse)
def create_incident(
    incident: IncidentCreate,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    new_incident = models.Incident(
        title=incident.title,
        description=incident.description,
        severity=incident.severity,
        status=incident.status,
    )

    db.add(new_incident)
    db.commit()
    db.refresh(new_incident)

    return new_incident


# ==============================
# GET ALL INCIDENTS API
# ==============================

@app.get("/incidents", response_model=IncidentListResponse)
def get_incidents(
    severity: Literal["LOW", "MEDIUM", "HIGH", "CRITICAL"] | None = Query(default=None),
    status: Literal["OPEN", "IN_PROGRESS", "RESOLVED"] | None = Query(default=None),
    search: str | None = Query(default=None, min_length=1),
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(models.Incident)

    if severity:
        query = query.filter(models.Incident.severity == severity)

    if status:
        query = query.filter(models.Incident.status == status)

    if search:
        query = query.filter(
            models.Incident.title.ilike(f"%{search}%")
        )

    incidents = query.order_by(
        models.Incident.created_at.desc()
    ).all()

    return {
        "total_incidents": len(incidents),
        "incidents": incidents,
    }


# ==============================
# GET SPECIFIC INCIDENT API
# ==============================

@app.get("/incidents/{incident_id}", response_model=IncidentResponse)
def get_incident(
    incident_id: int,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    incident = db.query(models.Incident).filter(
        models.Incident.id == incident_id
    ).first()

    if not incident:
        raise HTTPException(
            status_code=404,
            detail="Incident not found",
        )

    return incident


# ==============================
# UPDATE INCIDENT API
# ADMIN ONLY
# ==============================

@app.put("/incidents/{incident_id}", response_model=IncidentResponse)
def update_incident(
    incident_id: int,
    updated_data: IncidentCreate,
    current_user: models.User = Depends(get_admin_user),
    db: Session = Depends(get_db),
):
    incident = db.query(models.Incident).filter(
        models.Incident.id == incident_id
    ).first()

    if not incident:
        raise HTTPException(
            status_code=404,
            detail="Incident not found",
        )

    incident.title = updated_data.title
    incident.description = updated_data.description
    incident.severity = updated_data.severity
    incident.status = updated_data.status

    db.commit()
    db.refresh(incident)

    return incident


# ==============================
# DELETE INCIDENT API
# ADMIN ONLY
# ==============================

@app.delete("/incidents/{incident_id}")
def delete_incident(
    incident_id: int,
    current_user: models.User = Depends(get_admin_user),
    db: Session = Depends(get_db),
):
    incident = db.query(models.Incident).filter(
        models.Incident.id == incident_id
    ).first()

    if not incident:
        raise HTTPException(
            status_code=404,
            detail="Incident not found",
        )

    deleted_incident = {
        "id": incident.id,
        "title": incident.title,
    }

    db.delete(incident)
    db.commit()

    return {
        "message": "Incident deleted successfully",
        "deleted_incident": deleted_incident,
    }
