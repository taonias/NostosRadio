FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
COPY global.json NostosRadio.slnx ./
COPY src/Nostos.Api/Nostos.Api.csproj src/Nostos.Api/
RUN dotnet restore src/Nostos.Api/Nostos.Api.csproj
COPY src/ src/
RUN dotnet publish src/Nostos.Api/Nostos.Api.csproj -c Release -o /app/publish --no-restore /p:UseAppHost=false

FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS final
WORKDIR /app
ENV ASPNETCORE_HTTP_PORTS=8080 \
    DOTNET_RUNNING_IN_CONTAINER=true
COPY --from=build /app/publish .
USER $APP_UID
EXPOSE 8080
# Probe paths for the hosting platform: /health/live (process) and /health/ready (database)
ENTRYPOINT ["dotnet", "Nostos.Api.dll"]
