
#include <WiFi.h>
#include <WebServer.h>
#include <Wire.h>
#include <LiquidCrystal_I2C.h>

// ==========================================
// MUSH WATER - ESP32 FIRMWARE V1.1
// ==========================================

// WIFI CONFIGURATION

#define USE_HOME_WIFI false

const char* AP_NAME = "MUSH-WATER";
const char* AP_PASSWORD = "MushWater123";

// Fill these in only if using Tenda Wi-Fi
const char* HOME_WIFI = "YOUR_TENDA_WIFI";
const char* HOME_PASSWORD = "YOUR_TENDA_PASSWORD";

// ==========================================
// ESP32 PIN CONFIGURATION
// ==========================================

#define TRIG_PIN 5
#define ECHO_PIN 18

#define INLET_RELAY 26
#define DRAIN_RELAY 27

#define BUZZER_PIN 23

#define PAUSE_BUTTON 16
#define DRAIN_BUTTON 17

// ==========================================
// RELAY CONFIGURATION
// ==========================================

// Confirm this against your actual relay module.
// Most common relay boards are active LOW.

#define RELAY_ON LOW
#define RELAY_OFF HIGH

// ==========================================
// WATER SETTINGS
// ==========================================

const float TROUGH_DEPTH = 40.0;
const float STOP_LEVEL = 30.0;
const float REFILL_LEVEL = 28.0;
const float DRAIN_STOP_PERCENT = 5.0;

// ==========================================
// LCD AND SERVER
// ==========================================

LiquidCrystal_I2C lcd(0x3F, 16, 2);

WebServer server(80);

// ==========================================
// SYSTEM VARIABLES
// ==========================================

float waterDepth = 0;
float percentage = 0;
float distance = 0;

bool inletOpen = false;
bool drainOpen = false;

bool paused = true;
bool automaticMode = false;
bool drainMode = false;
bool sensorError = false;

bool fillDemand = false;

String errorMessage = "NONE";

unsigned long lastSensorRead = 0;
unsigned long lastLCDUpdate = 0;

// ==========================================
// VALVE SAFETY INTERLOCK
// ==========================================

void applyValves(bool inlet, bool drain) {

  // Never energize both valves together.
  if (inlet && drain) {
    inlet = false;
    drain = false;

    errorMessage = "VALVE INTERLOCK";
    automaticMode = false;
    drainMode = false;
    paused = true;
  }

  if (sensorError || paused) {
    inlet = false;
    drain = false;
  }

  inletOpen = inlet;
  drainOpen = drain;

  digitalWrite(
    INLET_RELAY,
    inletOpen ? RELAY_ON : RELAY_OFF
  );

  digitalWrite(
    DRAIN_RELAY,
    drainOpen ? RELAY_ON : RELAY_OFF
  );
}

void closeAllValves() {
  applyValves(false, false);
}

// ==========================================
// PAUSE SYSTEM
// ==========================================

void pauseSystem() {

  paused = true;
  automaticMode = false;
  drainMode = false;
  fillDemand = false;

  closeAllValves();

  digitalWrite(BUZZER_PIN, LOW);

  Serial.println("MUSH WATER PAUSED");
}

// ==========================================
// ULTRASONIC SENSOR
// ==========================================

float readDistance() {

  digitalWrite(TRIG_PIN, LOW);
  delayMicroseconds(3);

  digitalWrite(TRIG_PIN, HIGH);
  delayMicroseconds(10);

  digitalWrite(TRIG_PIN, LOW);

  unsigned long duration =
    pulseIn(ECHO_PIN, HIGH, 30000);

  if (duration == 0) {
    return -1;
  }

  return duration * 0.0343 / 2.0;
}

void updateWaterLevel() {

  float reading = readDistance();

  if (reading < 2 || reading > 400) {

    sensorError = true;
    errorMessage = "SENSOR ERROR";

    automaticMode = false;
    drainMode = false;
    fillDemand = false;

    closeAllValves();

    digitalWrite(BUZZER_PIN, HIGH);

    Serial.println("ULTRASONIC SENSOR ERROR");

    return;
  }

  distance = reading;

  // Sensor is mounted above the water.
  waterDepth = TROUGH_DEPTH - distance;

  waterDepth = constrain(
    waterDepth,
    0.0,
    TROUGH_DEPTH
  );

  percentage =
    (waterDepth / TROUGH_DEPTH) * 100.0;

  sensorError = false;

  if (errorMessage == "SENSOR ERROR") {
    errorMessage = "NONE";
  }

  digitalWrite(BUZZER_PIN, LOW);
}

// ==========================================
// AUTOMATIC CONTROL
// ==========================================

void automaticControl() {

  if (paused || sensorError) {
    closeAllValves();
    return;
  }

  if (automaticMode) {

    if (waterDepth >= STOP_LEVEL) {
      fillDemand = false;
    }

    if (waterDepth <= REFILL_LEVEL) {
      fillDemand = true;
    }

    applyValves(fillDemand, false);
  }

  if (drainMode) {

    // Drain only. Never open inlet simultaneously.
    if (percentage <= DRAIN_STOP_PERCENT) {

      drainMode = false;
      paused = true;

      closeAllValves();

      Serial.println("DRAIN COMPLETE");
    }
    else {
      applyValves(false, true);
    }
  }
}

// ==========================================
// LCD DISPLAY
// ==========================================

void updateLCD() {

  char line1[17];
  char line2[17];

  snprintf(
    line1,
    sizeof(line1),
    "Level:%4.1fcm",
    waterDepth
  );

  String mode;

  if (sensorError) {
    mode = "ERROR";
  }
  else if (paused) {
    mode = "PAUSED";
  }
  else if (automaticMode) {
    mode = "AUTO";
  }
  else if (drainMode) {
    mode = "DRAIN";
  }
  else {
    mode = "MANUAL";
  }

  snprintf(
    line2,
    sizeof(line2),
    "%3.0f%% %-7s",
    percentage,
    mode.c_str()
  );

  lcd.setCursor(0, 0);
  lcd.print(line1);

  lcd.setCursor(0, 1);
  lcd.print(line2);
}

// ==========================================
// WIFI CONFIGURATION
// ==========================================

void startWiFi() {

  if (USE_HOME_WIFI) {

    WiFi.mode(WIFI_STA);

    WiFi.begin(
      HOME_WIFI,
      HOME_PASSWORD
    );

    Serial.println("Connecting to Tenda Wi-Fi");

    unsigned long start = millis();

    while (
      WiFi.status() != WL_CONNECTED &&
      millis() - start < 15000
    ) {
      delay(500);
      Serial.print(".");
    }

    if (WiFi.status() == WL_CONNECTED) {

      Serial.println();
      Serial.println("TENDA CONNECTED");

      Serial.print("ESP32 IP: ");
      Serial.println(WiFi.localIP());

      return;
    }

    Serial.println("Tenda connection failed.");
  }

  WiFi.mode(WIFI_AP);

  WiFi.softAP(
    AP_NAME,
    AP_PASSWORD
  );

  Serial.println("MUSH WATER HOTSPOT READY");

  Serial.print("IP ADDRESS: ");
  Serial.println(WiFi.softAPIP());
}

// ==========================================
// API STATUS
// ==========================================

void handleStatus() {

  String json = "{";

  json += "\"waterDepthCm\":";
  json += String(waterDepth, 1);

  json += ",\"percentage\":";
  json += String(percentage, 1);

  json += ",\"inletValve\":\"";
  json += inletOpen ? "OPEN" : "CLOSED";
  json += "\"";

  json += ",\"drainValve\":\"";
  json += drainOpen ? "OPEN" : "CLOSED";
  json += "\"";

  json += ",\"mode\":\"";

  if (sensorError) {
    json += "ERROR";
  }
  else if (paused) {
    json += "PAUSED";
  }
  else if (automaticMode) {
    json += "AUTO";
  }
  else if (drainMode) {
    json += "DRAIN";
  }
  else {
    json += "MANUAL";
  }

  json += "\"";

  json += ",\"error\":\"";
  json += errorMessage;
  json += "\"";

  json += "}";

  server.sendHeader(
    "Access-Control-Allow-Origin",
    "*"
  );

  server.send(
    200,
    "application/json",
    json
  );
}

// ==========================================
// API CONTROL
// ==========================================

void handleControl() {

  if (server.method() != HTTP_POST) {

    server.send(
      405,
      "text/plain",
      "POST REQUIRED"
    );

    return;
  }

  String body = server.arg("plain");

  bool isPause =
    body.indexOf("\"action\":\"PAUSE\"") >= 0;

  if (sensorError && !isPause) {

    server.send(
      409,
      "text/plain",
      "SENSOR ERROR"
    );

    return;
  }

  if (body.indexOf("\"action\":\"PAUSE\"") >= 0) {

    pauseSystem();
  }

  else if (body.indexOf("\"action\":\"AUTO\"") >= 0) {

    paused = false;
    automaticMode = true;
    drainMode = false;

    fillDemand = waterDepth < STOP_LEVEL;

    automaticControl();
  }

  else if (body.indexOf("\"action\":\"INLET_OPEN\"") >= 0) {

    paused = false;
    automaticMode = false;
    drainMode = false;

    fillDemand = false;

    applyValves(true, false);
  }

  else if (body.indexOf("\"action\":\"INLET_CLOSE\"") >= 0) {

    applyValves(false, false);
  }

  else if (
    body.indexOf("\"action\":\"DRAIN_OPEN\"") >= 0 ||
    body.indexOf("\"action\":\"DRAIN\"") >= 0
  ) {

    paused = false;
    automaticMode = false;
    drainMode = true;

    automaticControl();
  }

  else if (body.indexOf("\"action\":\"DRAIN_CLOSE\"") >= 0) {

    drainMode = false;

    applyValves(false, false);
  }

  else {

    server.send(
      400,
      "text/plain",
      "UNKNOWN COMMAND"
    );

    return;
  }

  server.sendHeader(
    "Access-Control-Allow-Origin",
    "*"
  );

  server.send(
    200,
    "application/json",
    "{\"success\":true}"
  );
}

// ==========================================
// BUTTON CONTROLS
// ==========================================

void checkButtons() {

  static unsigned long lastPress = 0;

  if (millis() - lastPress < 300) {
    return;
  }

  if (digitalRead(PAUSE_BUTTON) == LOW) {

    pauseSystem();
    lastPress = millis();

    return;
  }

  if (digitalRead(DRAIN_BUTTON) == LOW) {

    if (!sensorError) {

      paused = false;
      automaticMode = false;
      drainMode = true;

      automaticControl();
    }

    lastPress = millis();
  }
}

// ==========================================
// SETUP
// ==========================================

void setup() {

  Serial.begin(115200);

  pinMode(TRIG_PIN, OUTPUT);
  pinMode(ECHO_PIN, INPUT);

  pinMode(INLET_RELAY, OUTPUT);
  pinMode(DRAIN_RELAY, OUTPUT);

  pinMode(BUZZER_PIN, OUTPUT);

  pinMode(PAUSE_BUTTON, INPUT_PULLUP);
  pinMode(DRAIN_BUTTON, INPUT_PULLUP);

  // Set safe output levels.
  digitalWrite(INLET_RELAY, RELAY_OFF);
  digitalWrite(DRAIN_RELAY, RELAY_OFF);
  digitalWrite(BUZZER_PIN, LOW);

  Wire.begin(21, 22);

  lcd.init();
  lcd.backlight();

  lcd.setCursor(0, 0);
  lcd.print("MUSH WATER");

  lcd.setCursor(0, 1);
  lcd.print("Starting...");

  delay(1500);

  startWiFi();

  server.on(
    "/api/status",
    HTTP_GET,
    handleStatus
  );

  server.on(
    "/api/control",
    HTTP_POST,
    handleControl
  );

  server.begin();

  Serial.println("MUSH WATER READY");

  updateWaterLevel();
  updateLCD();

  pauseSystem();
}

// ==========================================
// MAIN LOOP
// ==========================================

void loop() {

  server.handleClient();

  checkButtons();

  if (millis() - lastSensorRead >= 1000) {

    lastSensorRead = millis();

    updateWaterLevel();

    automaticControl();
  }

  if (millis() - lastLCDUpdate >= 1000) {

    lastLCDUpdate = millis();

    updateLCD();
  }
}
