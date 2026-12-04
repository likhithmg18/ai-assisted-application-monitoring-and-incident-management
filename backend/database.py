
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, declarative_base


# PostgreSQL database connection URL
DATABASE_URL = "postgresql+psycopg://postgres:Likhi2002@localhost:5432/incident_management"


# Create database engine
engine = create_engine(DATABASE_URL)


# Create database sessions
SessionLocal = sessionmaker(
    autocommit=False,
    autoflush=False,
    bind=engine
)


# Base class for SQLAlchemy models
Base = declarative_base()


# Database session dependency for FastAPI
def get_db():
    db = SessionLocal()

    try:
        yield db

    finally:
        db.close()


# Test database connection
if __name__ == "__main__":

    try:
        with engine.connect() as connection:
            print("Successfully connected to PostgreSQL!")

    except Exception as e:
        print("Database connection failed:", e)
