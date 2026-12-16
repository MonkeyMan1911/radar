
import time
import json
import socket
import network
import ubinascii
import hashlib

from machine import ADC, Pin, PWM

# -------------------------
# Wi-Fi
# -------------------------

SSID = "NAME"
PASSWORD = "PASSWORD"

wlan = network.WLAN(network.STA_IF)
wlan.active(True)
wlan.connect(SSID, PASSWORD)

print("Connecting to Wi-Fi...")

while not wlan.isconnected():
    time.sleep(0.2)

print("Connected!")
print("Pico IP:", wlan.ifconfig()[0])

# -------------------------
# Servo
# -------------------------

servo = PWM(Pin(6))
servo.freq(50)

MIN_PULSE = 0.5
MAX_PULSE = 2.5

def set_servo_angle(angle):
    angle = max(0, min(180, angle))

    pulse = MIN_PULSE + (angle / 180) * (MAX_PULSE - MIN_PULSE)
    duty = int((pulse / 20.0) * 65535)

    servo.duty_u16(duty)

# -------------------------
# Distance Sensor
# -------------------------

sensor = ADC(Pin(26))

calibration = [
    (0.08495, 5),
    (0.16785, 10),
    (0.22420, 15),
    (0.27025, 20),
    (0.37630, 25),
    (0.41340, 30),
    (0.52155, 35),
    (0.57375, 40),
    (0.62400, 45),
    (0.68980, 50),
    (0.75625, 55),
    (0.84400, 60),
    (0.91745, 65),
    (0.96665, 70),
    (1.04145, 75),
    (1.10760, 80),
    (1.17860, 85),
    (1.24115, 90)
]

def get_voltage():
    total = 0

    for _ in range(20):
        total += sensor.read_u16()
        time.sleep_ms(2)

    raw = total / 20
    return raw * 3.3 / 65535


def get_distance(voltage):
    for i in range(len(calibration) - 1):
        v1, d1 = calibration[i]
        v2, d2 = calibration[i + 1]

        if v1 <= voltage <= v2:
            return d1 + (voltage - v1) * (d2 - d1) / (v2 - v1)

    return None

# -------------------------
# WebSocket Server
# -------------------------

server = socket.socket()
server.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
server.bind(("0.0.0.0", 8765))
server.listen(1)

print("WebSocket server running on port 8765")
print("Waiting for browser...")

client, addr = server.accept()
print("Browser connected:", addr)

request = client.recv(1024).decode()

key = ""

for line in request.split("\r\n"):
    if line.lower().startswith("sec-websocket-key:"):
        key = line.split(":", 1)[1].strip()

accept = ubinascii.b2a_base64(
    hashlib.sha1(
        (key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").encode()
    ).digest()
).strip().decode()

response = (
    "HTTP/1.1 101 Switching Protocols\r\n"
    "Upgrade: websocket\r\n"
    "Connection: Upgrade\r\n"
    "Sec-WebSocket-Accept: " + accept + "\r\n\r\n"
)

client.send(response.encode())

def send_ws(data):
    payload = json.dumps(data).encode()
    length = len(payload)

    if length < 126:
        frame = bytes([0x81, length]) + payload
    elif length < 65536:
        frame = bytes([0x81, 126]) + length.to_bytes(2, "big") + payload
    else:
        raise ValueError("Message too large")

    client.send(frame)

# -------------------------
# Radar Loop
# -------------------------

ANGLE_MIN = 0
ANGLE_MAX = 180

STEP = 2
DELAY = 0.08

angle = ANGLE_MIN
direction = 1

print("Radar started!")

try:
	while True:
		# Move servo
		set_servo_angle(angle)

		# Allow servo to reach position
		time.sleep(DELAY)

		# Read distance
		voltage = get_voltage()
		distance = get_distance(voltage)

		# Send data to browser
		try:
			send_ws({
				"angle": angle,
				"distance": round(distance, 2) if distance is not None else None
			})
		except OSError as e:
			print("WebSocket error:", e)

		print("Angle:", angle, "Distance:", distance)

		# Update angle
		angle += STEP * direction

		if angle >= ANGLE_MAX:
			angle = ANGLE_MAX
			direction = -1

		elif angle <= ANGLE_MIN:
			angle = ANGLE_MIN
			direction = 1

except KeyboardInterrupt:
    print("Stopping radar...")

    set_servo_angle(0)
    time.sleep(0.5)  # Give servo time to reach 0°

    servo.deinit()
    client.close()
    server.close()

    print("Servo returned to 0°.")
