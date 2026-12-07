"""Database connection and table definitions for Skin Street."""

import os
from datetime import date, datetime
from decimal import Decimal
from functools import lru_cache

from dotenv import load_dotenv
from sqlalchemy import Boolean, Date, DateTime, ForeignKey, Integer, Numeric, Text, create_engine, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column

# Read settings such as DATABASE_URL from the .env file.
load_dotenv()


# Base class that all tables share.
class Base(DeclarativeBase):
    pass


# One row for each market item, for example one wear of one skin.
class Item(Base):
    __tablename__ = "items"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    market_hash_name: Mapped[str] = mapped_column(Text, unique=True, nullable=False)
    weapon: Mapped[str | None] = mapped_column(Text)
    skin: Mapped[str | None] = mapped_column(Text)
    wear: Mapped[str | None] = mapped_column(Text)
    stattrak: Mapped[bool] = mapped_column(Boolean, default=False)
    souvenir: Mapped[bool] = mapped_column(Boolean, default=False)
    rarity: Mapped[str | None] = mapped_column(Text)
    collection: Mapped[str | None] = mapped_column(Text)
    image_url: Mapped[str | None] = mapped_column(Text)
    category: Mapped[str | None] = mapped_column(Text)   # Rifles, Snipers, Pistols, SMGs, Heavy, Knives, Gloves


# One row for each item, for each day.
class Price(Base):
    __tablename__ = "prices"

    item_id: Mapped[int] = mapped_column(ForeignKey("items.id"), primary_key=True)
    date: Mapped[date] = mapped_column(Date, primary_key=True)
    median_price: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    volume: Mapped[int] = mapped_column(Integer, nullable=False)


# One prepared API answer. api/prepare_answers.py fills this table every morning.
class SavedAnswer(Base):
    __tablename__ = "saved_answers"

    question: Mapped[str] = mapped_column(Text, primary_key=True)
    answer: Mapped[dict] = mapped_column(JSONB, nullable=False)


# When each price update finished. collector/update_prices.py adds one row for each run.
class PriceUpdate(Base):
    __tablename__ = "price_updates"

    finished_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), primary_key=True)


# Make a database engine from the DATABASE_URL setting.
# lru_cache makes it once, so the whole program shares the same connections.
@lru_cache(maxsize=1)
def get_engine():
    database_url = os.environ["DATABASE_URL"].strip()

    # Hosts such as Neon write "postgresql://". SQLAlchemy needs to know the driver's name too.
    if database_url.startswith("postgresql://"):
        database_url = database_url.replace("postgresql://", "postgresql+psycopg://", 1)

    # pool_pre_ping checks a connection before use, because Neon closes quiet ones.
    return create_engine(database_url, pool_pre_ping=True)


# Create any tables that do not exist yet, and add columns that came later.
def create_tables():
    engine = get_engine()
    Base.metadata.create_all(engine)

    # create_all does not change a table that already exists, so add new columns here.
    with engine.begin() as connection:
        connection.execute(text("alter table items add column if not exists category text"))

    print("Tables are ready: items, prices")


if __name__ == "__main__":
    create_tables()
