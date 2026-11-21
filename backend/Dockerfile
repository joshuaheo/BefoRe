# Build Spring Boot using the repository's pinned Gradle wrapper.
FROM eclipse-temurin:21-jdk AS builder
WORKDIR /workspace
COPY gradlew gradlew.bat build.gradle settings.gradle ./
COPY gradle ./gradle
RUN chmod +x ./gradlew
COPY src ./src
RUN ./gradlew --no-daemon bootJar -x test

# Render free plan has limited RAM; use a JRE-only runtime image.
FROM eclipse-temurin:21-jre
WORKDIR /app
ENV JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=60 -XX:+UseSerialGC"
# Never expose a public Gemini endpoint without a shared demo access token.
ENV RECLEAN_REQUIRE_DEMO_TOKEN=false
COPY --from=builder /workspace/build/libs/*.jar /app/app.jar
EXPOSE 10000
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
