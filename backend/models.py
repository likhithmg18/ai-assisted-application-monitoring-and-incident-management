
from sqlalchemy import Column, Integer, String, Text, DateTime
from sqlalchemy.sql import func

from database import Base


# Incident Database Model
class Incident(Base):

    __tablename__ = "incidents"

    id = Column(Integer, primary_key=True, index=True)

    title = Column(String(200), nullable=False)

    description = Column(Text, nullable=False)

    severity = Column(String(20), nullable=False)

    status = Column(String(20), default="OPEN")

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now()
    )


# User Database Model
class User(Base):

    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)

    username = Column(String(100), unique=True, nullable=False)

    email = Column(String(150), unique=True, nullable=False)

    hashed_password = Column(String(255), nullable=False)

    role = Column(String(20), default="EMPLOYEE")

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now()
    )
