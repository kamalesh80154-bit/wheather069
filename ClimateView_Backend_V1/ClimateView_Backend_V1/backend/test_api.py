import requests

url = "https://geocoding-api.open-meteo.com/v1/search"

params = {
    "name": "Chennai",
    "count": 1
}

response = requests.get(url, params=params, timeout=10)

print(response.status_code)
print(response.json())
data = response.json()

latitude = data["results"][0]["latitude"]
longitude = data["results"][0]["longitude"]

print("Latitude:", latitude)
print("Longitude:", longitude)
weather_url = "https://api.open-meteo.com/v1/forecast"

weather_params = {
    "latitude": latitude,
    "longitude": longitude,
    "current": "temperature_2m,relative_humidity_2m,wind_speed_10m,precipitation,weather_code",
    "timezone": "auto"
}

weather_response = requests.get(
    weather_url,
    params=weather_params,
    timeout=10
)

print(weather_response.status_code)
print(weather_response.json())
weather_data = weather_response.json()

current = weather_data["current"]

temperature = current["temperature_2m"]
humidity = current["relative_humidity_2m"]
wind_speed = current["wind_speed_10m"]
precipitation = current["precipitation"]
weather_code = current["weather_code"]

print("Temperature:", temperature)
print("Humidity:", humidity)
print("Wind Speed:", wind_speed)
print("Precipitation:", precipitation)
print("Weather Code:", weather_code)
weather_conditions = {
    0: "Clear sky",
    1: "Mainly clear",
    2: "Partly cloudy",
    3: "Overcast",
    45: "Fog",
    48: "Depositing rime fog",
    51: "Light drizzle",
    53: "Moderate drizzle",
    55: "Dense drizzle",
    56: "Light freezing drizzle",
    57: "Dense freezing drizzle",
    61: "Slight rain",
    63: "Moderate rain",
    65: "Heavy rain",
    66: "Light freezing rain",
    67: "Heavy freezing rain",
    71: "Slight snowfall",
    73: "Moderate snowfall",
    75: "Heavy snowfall",
    77: "Snow grains",
    80: "Slight rain showers",
    81: "Moderate rain showers",
    82: "Violent rain showers",
    85: "Slight snow showers",
    86: "Heavy snow showers",
    95: "Thunderstorm",
    96: "Thunderstorm with slight hail",
    99: "Thunderstorm with heavy hail"
}

condition = weather_conditions.get(weather_code, "Unknown")

print("Weather Condition:", condition)
city_name = data["results"][0]["name"]

result = {
    "city": city_name,
    "temperature": temperature,
    "humidity": humidity,
    "wind_speed": wind_speed,
    "precipitation": precipitation,
    "weather_code": weather_code,
    "condition": condition
}

print(result)