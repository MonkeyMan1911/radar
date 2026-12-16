# Pico W Radar

A radar-style distance scanner built using a **Raspberry Pi Pico W**, an
analog distance sensor, and a positional servo. The distance sensor is
mounted to the servo, which sweeps it across an area. The Pico W
measures distance at each angle and sends the readings over Wi-Fi to a
browser-based radar display built with **ExcaliburJS**, **TypeScript**,
and **Vite**.

## How it works

1.  The Pico W connects to the configured Wi-Fi network.
2.  The servo rotates the attached distance sensor through a 0°--180°
    sweep.
3.  The Pico reads the sensor's analog output and converts the voltage
    to distance using the calibration table in `pico/main.py`.
4.  The Pico sends each angle and distance reading to the web app
    through a WebSocket connection on port `8765`.
5.  The browser displays the sweep and plots detections according to
    their measured angles and distances.

## Hardware

  Component                       Pico W connection
  ------------------------------- -------------------
  Servo signal                    GP6
  Analog distance sensor output   GP26 / ADC0

The distance sensor is physically attached to the servo so that it turns
as the servo sweeps. Connect power and ground according to the
requirements of your particular sensor and servo. Use an appropriate
power supply for the servo, and connect the supply ground to Pico
ground.

**Important:** Do not apply a voltage higher than the Pico's permitted
ADC input voltage to GP26. Check the requirements of your specific
components before wiring them.

## Project structure

``` text
radar/
├── pico/
│   └── main.py          # Pico W firmware: servo, sensor, Wi-Fi, WebSocket server
└── web/
    ├── index.html       # Radar dashboard layout
    ├── package.json     # Web dependencies and scripts
    └── src/
        ├── main.ts      # WebSocket client and ExcaliburJS radar display
        └── style.css    # Dashboard styling
```

## Setup

### 1. Configure the Pico W

Open `pico/main.py` and enter your Wi-Fi credentials:

``` python
SSID = "YOUR_WIFI_NAME"
PASSWORD = "YOUR_WIFI_PASSWORD"
```

Save `main.py` to the Pico W and run it using MicroPython. Once
connected, the Pico prints its IP address and starts the WebSocket
server on port `8765`.

### 2. Configure the web app

Open `web/src/main.ts` and set `PICO_IP` to the IP address printed by
the Pico:

``` ts
const PICO_IP = "YOUR_PICO_IP";
```

The web app uses this address to connect to the Pico:

``` text
ws://YOUR_PICO_IP:8765
```

The Pico W and the computer running the web app must be connected to the
same local network. Some networks and mobile hotspots prevent devices
from communicating with each other.

### 3. Run the web app

Open a terminal in the `web/` directory and run:

``` bash
npm install
npm run dev
```

Open the local URL provided by Vite in your browser.

To build the project:

``` bash
npm run build
```

To preview the production build:

``` bash
npm run serve
```

## Radar display

The web interface includes:

-   **Radar sweep:** Displays the sensor's current scanning angle.
-   **Detection blips:** Plots distance readings at their corresponding
    angles.
-   **Fixed distance scale:** Uses an absolute distance scale up to 90
    cm, so readings from different sweeps remain comparable.
-   **Readings panel:** Displays the latest angle and distance
    information.
-   **Connection indicator:** Shows whether the browser is connected to
    the Pico.
-   **Clear button:** Clears the currently displayed detections.

Detection blips remain visible for approximately 8 seconds before being
removed.

## Current settings

The main settings are defined in `pico/main.py`.

  Setting                             Value
  --------------------------- -------------
  Servo signal pin                      GP6
  Servo frequency                     50 Hz
  Servo pulse range             0.5--2.5 ms
  Scan range                       0°--180°
  Scan step                              2°
  Servo settling delay               0.08 s
  ADC samples per reading                20
  Calibrated distance range        5--90 cm
  WebSocket port                       8765

The voltage-to-distance calibration values are specific to the distance
sensor used in this project. Different sensors or mounting setups may
require a new calibration.

## Troubleshooting

### The web app shows `DISCONNECTED`

-   Make sure the Pico W successfully connected to Wi-Fi.
-   Check that `PICO_IP` in `web/src/main.ts` matches the Pico's current
    IP address.
-   Make sure both devices are on the same network and can communicate
    locally.
-   Check that the Pico firmware is still running.

### No distance readings appear

-   Check the sensor's analog output connection to GP26.
-   Make sure the sensor is powered correctly.
-   Check that the sensor voltage falls within the calibrated range of
    5--90 cm.

### The servo does not move correctly

-   Check that the servo signal wire is connected to GP6.
-   Verify that the servo has an adequate power supply.
-   Make sure the servo's ground and Pico ground are connected.
-   Confirm that the servo supports the configured pulse range.

## Technologies

-   Raspberry Pi Pico W
-   MicroPython
-   Analog distance sensor
-   Positional servo
-   PWM
-   WebSockets
-   TypeScript
-   Vite
-   ExcaliburJS
