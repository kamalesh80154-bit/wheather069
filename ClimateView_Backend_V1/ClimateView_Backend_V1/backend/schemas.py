from pydantic import BaseModel


class WeatherResponse(BaseModel):
    city: str
    latitude: float
    longitude: float
    temperature: float
    humidity: int
    wind_speed: float
    precipitation: float
    weather_code: int
    condition: str