const video = document.getElementById("video");

let cameraStream = null;
let model = null;
let lastResponse = "";
let recognition = null;
let voiceEnabled = false;

function getLanguage() {
    return document.getElementById("language").value;
}

async function saveEvent(type, details) {
    try {
        const response = await fetch("/api/events", {
            method: "POST",
            headers: {"Content-Type": "application/json"},
            body: JSON.stringify({
                event_type: type,
                details: details,
                language: getLanguage()
            })
        });

        const data = await response.json();

        if (!data.saved) {
            console.error("Database error:", data.error);
        }
    } catch (error) {
        console.error("Event logging failed:", error);
    }
}

function speak(message) {
    lastResponse = message;
    document.getElementById("result").innerText = message;

    speechSynthesis.cancel();

    const speech = new SpeechSynthesisUtterance(message);
    speech.lang = getLanguage();
    speech.rate = 0.9;

    speechSynthesis.speak(speech);
}

async function startCamera() {
    try {
        if (cameraStream) return;

        cameraStream = await navigator.mediaDevices.getUserMedia({
            video: {facingMode: "environment"},
            audio: false
        });

        video.srcObject = cameraStream;

        speak("Camera started successfully.");
        saveEvent("camera_started", "Camera started");

    } catch (error) {
        speak("Camera permission denied or unavailable.");
        saveEvent("camera_error", error.message);
        console.error(error);
    }
}

function stopCamera() {
    if (cameraStream) {
        cameraStream.getTracks().forEach(track => track.stop());
        cameraStream = null;
        video.srcObject = null;

        speak("Camera stopped.");
        saveEvent("camera_stopped", "Camera stopped");
    } else {
        speak("Camera is not running.");
    }
}

function captureImage() {
    if (!cameraStream || video.readyState < 2) {
        return null;
    }

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    const context = canvas.getContext("2d");
    context.drawImage(video, 0, 0, canvas.width, canvas.height);

    return canvas;
}

async function loadModel() {
    if (!model) {
        speak("Loading object detection model.");

        model = await cocoSsd.load({
            base: "lite_mobilenet_v2"
        });
    }

    return model;
}

async function detectObjects() {
    try {
        const image = captureImage();

        if (!image) {
            speak("Please start the camera first.");
            return;
        }

        speak("Analysing the image.");

        const detector = await loadModel();
        const predictions = await detector.detect(image);

        const output = document.getElementById("objects");
        output.innerHTML = "";

        if (predictions.length === 0) {
            output.innerText = "No objects detected.";
            speak("No common objects detected.");
            saveEvent("object_detection", "No objects detected");
            return;
        }

        const names = [];

        predictions.forEach(item => {
            names.push(item.class);

            const p = document.createElement("p");
            p.innerText = item.class + " - " +
                Math.round(item.score * 100) + "% confidence";

            output.appendChild(p);
        });

        const uniqueNames = [...new Set(names)];

        let message;

        if (getLanguage() === "te-IN") {
            message = "కనిపిస్తున్న వస్తువులు: " + uniqueNames.join(", ");
        } else if (getLanguage() === "hi-IN") {
            message = "दिखाई देने वाली वस्तुएँ: " + uniqueNames.join(", ");
        } else {
            message = "I can identify: " + uniqueNames.join(", ");
        }

        speak(message);
        saveEvent("object_detection", uniqueNames.join(", "));

    } catch (error) {
        console.error(error);
        speak("Object detection failed.");
        saveEvent("detection_error", error.message);
    }
}

async function readText() {
    try {
        const image = captureImage();

        if (!image) {
            speak("Please start the camera first.");
            return;
        }

        speak("Reading the text. Please wait.");

        let language = "eng";

        if (getLanguage() === "te-IN") {
            language = "tel";
        } else if (getLanguage() === "hi-IN") {
            language = "hin";
        }

        const result = await Tesseract.recognize(image, language);
        const extractedText = result.data.text.trim();

        document.getElementById("textResult").innerText =
            extractedText || "No text found.";

        if (extractedText) {
            speak(extractedText.slice(0, 900));
            saveEvent("text_reading", "OCR completed");
        } else {
            speak("No readable text found.");
            saveEvent("text_reading", "No readable text found");
        }

    } catch (error) {
        console.error(error);
        speak("Text reading failed.");
        saveEvent("text_reading_error", error.message);
    }
}

function startListening() {
    const SpeechRecognition =
        window.SpeechRecognition ||
        window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
        speak("Voice recognition is not supported in this browser.");
        return;
    }

    recognition = new SpeechRecognition();
    recognition.lang = getLanguage();
    recognition.continuous = false;
    recognition.interimResults = false;

    recognition.onresult = function(event) {
        const command = event.results[0][0].transcript.toLowerCase();

        document.getElementById("userText").innerText = command;
        saveEvent("voice_command", command);

        if (
            command.includes("start camera") ||
            command.includes("కెమెరా ప్రారంభించు") ||
            command.includes("कैमरा शुरू")
        ) {
            startCamera();

        } else if (
            command.includes("stop camera") ||
            command.includes("కెమెరా ఆపు") ||
            command.includes("कैमरा बंद")
        ) {
            stopCamera();

        } else if (
            command.includes("read") ||
            command.includes("చదువు") ||
            command.includes("पढ़ो")
        ) {
            readText();

        } else if (
            command.includes("detect") ||
            command.includes("describe") ||
            command.includes("what is") ||
            command.includes("వివరించు") ||
            command.includes("पहचान")
        ) {
            detectObjects();

        } else {
            speak("Please say describe this, detect objects or read text.");
        }
    };

    recognition.onerror = function(event) {
        console.error(event.error);
        document.getElementById("voiceStatus").innerText =
            "Voice error: " + event.error;
        saveEvent("voice_error", event.error);
    };

    recognition.onend = function() {
        if (voiceEnabled) {
            document.getElementById("voiceStatus").innerText =
                "Voice assistant is ready. Click to listen again.";
        }
    };

    recognition.start();
    saveEvent("voice_listening", "Voice recognition started");
}

function repeatResponse() {
    if (lastResponse) {
        speak(lastResponse);
        saveEvent("repeat_response", "Repeated last response");
    }
}

// Enable voice control after a user click.
// Each click starts one listening session.
window.addEventListener("load", function() {
    const status = document.getElementById("voiceStatus");

    document.addEventListener("click", function() {
        if (!voiceEnabled) {
            voiceEnabled = true;
        }

        if (recognition) {
            try {
                recognition.stop();
            } catch (error) {
                console.error(error);
            }
        }

        status.innerText = "Voice assistant is listening.";
        startListening();
    });
});