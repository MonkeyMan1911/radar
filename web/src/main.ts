import * as ex from "excalibur";
import "./style.css";

// ----------------------------------
// CONFIGURATION
// ----------------------------------

const PICO_IP = "172.20.10.3";
const WS_URL = `ws://${PICO_IP}:8765`;

const MAX_DISTANCE = 90;
const BLIP_LIFETIME = 8000;
const MAX_BLIPS = 120;

const WIDTH = 1000;
const HEIGHT = 700;

// ----------------------------------
// COLORS
// ----------------------------------

const COLORS = {
    background: ex.Color.fromHex("#07110e"),
    green: ex.Color.fromHex("#38ff9c"),
    dimGreen: ex.Color.fromHex("#174b36"),
    faintGreen: ex.Color.fromHex("#103322"),
    brightGreen: ex.Color.fromHex("#aaffd1"),
    text: ex.Color.fromHex("#b5ffd9"),
};

// ----------------------------------
// DATA
// ----------------------------------

interface RadarReading {
    angle: number;
    distance: number | null;
    timestamp: number;
}

let currentAngle = 90;
let currentDistance: number | null = null;

let blips: RadarReading[] = [];
let lastBlipCleanup = 0;

let socket: WebSocket | null = null;
let connected = false;


// ----------------------------------
// HTML ELEMENTS
// ----------------------------------

const statusElement = document.getElementById("status")!;
const statusDot = document.getElementById("status-dot")!;
const socketState = document.getElementById("socket-state")!;

const angleElement = document.getElementById("angle")!;
const distanceElement = document.getElementById("distance")!;
const detectionsElement = document.getElementById("detections")!;
const lastUpdateElement = document.getElementById("last-update")!;

// ----------------------------------
// WEBSOCKET
// ----------------------------------

function connect() {
    if (
        socket &&
        (socket.readyState === WebSocket.CONNECTING ||
         socket.readyState === WebSocket.OPEN)
    ) {
        return;
    }

    statusElement.textContent = "CONNECTING";
    socketState.textContent = "CONNECTING";
    statusDot.style.background = "#e5a33a";

    socket = new WebSocket(WS_URL);

    socket.onopen = () => {
        connected = true;

        statusElement.textContent = "CONNECTED";
        socketState.textContent = "ONLINE";
        statusDot.style.background = "#38ff9c";

        console.log("Connected to Pico.");
    };

    socket.onmessage = (event) => {
        try {
            const data = JSON.parse(event.data);

            if (
                typeof data.angle !== "number" ||
                !Number.isFinite(data.angle)
            ) {
                return;
            }

            currentAngle = Math.max(0, Math.min(180, data.angle));

            if (
				typeof data.distance === "number" &&
				Number.isFinite(data.distance) &&
				data.distance > 0 &&
				data.distance <= MAX_DISTANCE
			) {
				currentDistance = data.distance;

				blips.push({
					angle: currentAngle,
					distance: data.distance,
					timestamp: Date.now()
				});
			}
			else {
				currentDistance = null;
			}

            updateReadings();

        }
		catch (error) {
            console.error("Invalid radar data:", error);
        }
    };

    socket.onclose = () => {
        connected = false;

        statusElement.textContent = "DISCONNECTED";
        socketState.textContent = "OFFLINE";
        statusDot.style.background = "#ff5555";

        console.log("Pico disconnected. Retrying in 2 seconds.");

        setTimeout(connect, 2000);
    };

    socket.onerror = (error) => {
        console.error("WebSocket error:", error);
        socket?.close();
    };
}

// ----------------------------------
// UPDATE HTML READINGS
// ----------------------------------

function updateReadings() {
    angleElement.textContent = `${Math.round(currentAngle)}°`;

    distanceElement.textContent =
        currentDistance !== null
            ? `${currentDistance.toFixed(1)} cm`
            : "---";

    detectionsElement.textContent = blips.length.toString();

    lastUpdateElement.textContent =
        new Date().toLocaleTimeString();
}

// ----------------------------------
// RADAR COORDINATES
// ----------------------------------

function getRadarCenter() {
    return {
        x: WIDTH / 2,
        y: HEIGHT * 0.87,
    };
}

function getRadarRadius() {
    return Math.min(WIDTH * 0.44, HEIGHT * 0.66);
}

// Converts angle and distance into screen coordinates.
// 0 degrees = left
// 90 degrees = top
// 180 degrees = right

function getPosition(angle: number, distance: number) {
    const center = getRadarCenter();
    const radius = getRadarRadius();

    const radians = Math.PI - (angle * Math.PI / 180);
    const distanceRadius = (distance / MAX_DISTANCE) * radius;

    return {
        x: center.x + Math.cos(radians) * distanceRadius,
        y: center.y - Math.sin(radians) * distanceRadius,
    };
}

// ----------------------------------
// DRAW RADAR GRID
// ----------------------------------
let radarGrid: ex.Canvas | null = null;
function drawRadar(ctx: ex.ExcaliburGraphicsContext) {
    const center = getRadarCenter();
    const radius = getRadarRadius();

    // Draw semicircular range rings.

    const ringDistances = [0.25, 0.5, 0.75, 1];

    for (const fraction of ringDistances) {
        const r = radius * fraction;

        let previous = getPosition(0, MAX_DISTANCE * fraction);

        for (let angle = 6; angle <= 180; angle += 6) {
            const radians = Math.PI - (angle * Math.PI / 180);

            const next = {
                x: center.x + Math.cos(radians) * r,
                y: center.y - Math.sin(radians) * r,
            };

            ctx.drawLine(
                ex.vec(previous.x, previous.y),
                ex.vec(next.x, next.y),
                COLORS.dimGreen,
                1
            );

            previous = next;
        }
    }

    // Horizontal baseline.

    ctx.drawLine(
        ex.vec(center.x - radius, center.y),
        ex.vec(center.x + radius, center.y),
        COLORS.green,
        2
    );

    // Angle lines every 30 degrees.

    for (let angle = 0; angle <= 180; angle += 30) {
        const end = getPosition(angle, MAX_DISTANCE);

        ctx.drawLine(
            ex.vec(center.x, center.y),
            ex.vec(end.x, end.y),
            COLORS.faintGreen,
            1
        );
    }

    // Center point.

    ctx.drawCircle(
        ex.vec(center.x, center.y),
        5,
        COLORS.green
    );
}

// ----------------------------------
// DRAW DETECTION BLIPS
// ----------------------------------

function drawBlips(ctx: ex.ExcaliburGraphicsContext) {
    const now = Date.now();

    if (now - lastBlipCleanup > 500) {
        blips = blips.filter(
            blip => now - blip.timestamp < BLIP_LIFETIME
        );

        lastBlipCleanup = now;
    }

    for (const blip of blips) {
        const age = now - blip.timestamp;
        const progress = age / BLIP_LIFETIME;

        // Absolute position based on the original measurement.
        const position = getPosition(
            blip.angle,
            blip.distance
        );

        const color =
            progress > 0.65 ? COLORS.faintGreen :
            progress > 0.3 ? COLORS.green :
            COLORS.brightGreen;

        ctx.drawCircle(
            ex.vec(position.x, position.y),
            5,
            color
        );
    }
}

// ----------------------------------
// DRAW LIVE SWEEP
// ----------------------------------

function drawSweep(ctx: ex.ExcaliburGraphicsContext) {
    const center = getRadarCenter();
    const end = getPosition(currentAngle, MAX_DISTANCE);

    // Main sweep line.

    ctx.drawLine(
        ex.vec(center.x, center.y),
        ex.vec(end.x, end.y),
        COLORS.brightGreen,
        3
    );

    // Small marker at the end of the sweep.

    ctx.drawCircle(
        ex.vec(end.x, end.y),
        4,
        COLORS.green
    );
}

// ----------------------------------
// EXCALIBUR SCENE
// ----------------------------------

class RadarScene extends ex.Scene {
    onPostDraw(ctx: ex.ExcaliburGraphicsContext) {
        ctx.save();

        drawRadar(ctx);
        drawBlips(ctx);
        drawSweep(ctx);

        ctx.restore();
    }
}

// ----------------------------------
// START ENGINE
// ----------------------------------

const game = new ex.Engine({
    width: WIDTH,
    height: HEIGHT,
    canvasElementId: "game",
    displayMode: ex.DisplayMode.FitScreen,
    backgroundColor: COLORS.background,
});

game.addScene("radar", new RadarScene());

game.goToScene("radar");

game.start();

// ----------------------------------
// CLEAR BUTTON
// ----------------------------------

document
    .getElementById("clear-button")!
    .addEventListener("click", () => {
        blips = [];
        updateReadings();
    });

// ----------------------------------
// START CONNECTION
// ----------------------------------

connect();
