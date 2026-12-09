# ClimateView – Weather Reporting System

## Project Overview

ClimateView is a weather reporting application designed to provide current weather information for cities worldwide. The backend retrieves geographical coordinates and weather data using the Open-Meteo API and delivers structured JSON responses through FastAPI.

This version represents the initial backend prototype.

## Features

- Dynamic city-based weather search
- Current temperature and humidity
- Wind speed and precipitation
- Latitude and longitude retrieval
- Human-readable weather conditions
- Input validation
- Error and exception handling
- Pydantic response validation
- Interactive Swagger API documentation

## Technology Stack

- Python
- FastAPI
- Uvicorn
- Pydantic
- Requests
- Open-Meteo API
- REST API
- JSON

## Project Structure

    climateview/
    ├── backend/
    │   ├── main.py
    │   ├── weather_service.py
    │   ├── schemas.py
    │   └── test_api.py
    ├── requirements.txt
    └── README.md

## Installation and Setup

### 1. Prerequisites

- Python 3.10 or above, compatible with the listed dependencies
- VS Code or any Python IDE
- Internet connection

### 2. Create a virtual environment

    python -m venv .venv

### 3. Activate the virtual environment (Windows PowerShell)

    .\.venv\Scripts\Activate.ps1

### 4. Install dependencies

    python -m pip install -r requirements.txt

### 5. Run the backend server

    python -m uvicorn backend.main:app --reload

## Server Details

- Host: 127.0.0.1
- Port: 8000
- Base URL: http://127.0.0.1:8000
- Swagger UI: http://127.0.0.1:8000/docs

## API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| GET | / | Backend health and welcome message |
| GET | /api/weather?city=Chennai | Retrieve current weather information |
| GET | /docs | Interactive API documentation |

## Sample API Response

    {
        "city": "Chennai",
        "latitude": 13.08784,
        "longitude": 80.27847,
        "temperature": 28.6,
        "humidity": 58,
        "wind_speed": 15.9,
        "precipitation": 0.0,
        "weather_code": 3,
        "condition": "Overcast"
    }

Temperature is measured in Celsius, humidity in percentage, wind speed in km/h and precipitation in mm.

The actual values vary according to current weather conditions.

## HTTP Status Codes

| Code | Description |
|---|---|
| 200 | Successful response |
| 400 | City name cannot be empty |
| 404 | City not found |
| 422 | Validation error |
| 502 | External weather API error |
| 503 | Weather service unavailable |
| 504 | Weather service request timed out |

## Frontend Integration

The backend provides REST API endpoints that can be consumed by a React frontend.

CORS configuration is pending and should be configured according to the frontend origin, or a development proxy can be used.

## Data Source

Weather data is provided by Open-Meteo.

Website: https://open-meteo.com/

No API key is required for the free non-commercial API, subject to its usage limits and terms.

## Future Enhancements

- CORS configuration
- React frontend integration
- 7-day weather forecasting
- Air quality index (AQI)
- Historical climate data
- Application deployment

## Project Status

Version: 1.0.0

Status: Initial backend prototype completed.

Core functionality and common error scenarios have been tested. Final runtime verification after Pydantic integration and separate 502/504 failure testing are pending.