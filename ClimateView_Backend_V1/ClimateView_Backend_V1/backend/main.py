import requests
from fastapi import FastAPI, HTTPException
from backend.weather_service import get_weather
from backend.schemas import WeatherResponse
app = FastAPI(
    title="ClimateView API",
    description="Weather and Climate Reporting System",
    version="1.0.0"
)

@app.get("/")
def home():
    return {
        "message": "Welcome to ClimateView Backend",
        "status": "Running successfully"
    }
@app.get(
    "/api/weather",
    response_model=WeatherResponse,
    summary="Get current weather",
    description="Retrieve current weather information for a given city.",
    responses={
        400: {"description": "City name cannot be empty"},
        404: {"description": "City not found"},
        502: {"description": "External weather API error"},
        503: {"description": "Weather service is unavailable"},
        504: {"description": "Weather service request timed out"}
    }
)
def weather(city: str):

    city = city.strip()

    if not city:
        raise HTTPException(
            status_code=400,
            detail="City name cannot be empty"
        )

    try:
        return get_weather(city)

    except requests.exceptions.Timeout:
        raise HTTPException(
            status_code=504,
            detail="Weather service request timed out"
        )

    except requests.exceptions.ConnectionError:
        raise HTTPException(
            status_code=503,
            detail="Weather service is unavailable"
        )

    except requests.exceptions.RequestException:
        raise HTTPException(
            status_code=502,
            detail="External weather API error"
        )

    except ValueError as e:
        raise HTTPException(
            status_code=404,
            detail=str(e)
        )