alert("ลิงก์เข้าฟาร์ม: " + window.location.href);

var firebaseConfig = {
    apiKey: "AIzaSyC4uuRw8xmMqtEJgmTmtyjkFbHbuLfbEkI",
    authDomain: "smartagri-65587.firebaseapp.com",
    databaseURL: "https://smartagri-65587-default-rtdb.firebaseio.com",
    projectId: "smartagri-65587",
    storageBucket: "smartagri-65587.firebasestorage.app",
    messagingSenderId: "746540378368",
    appId: "1:746540378368:web:a85007fb59abc773c8abe5",
    measurementId: "G-3GFGYR3E4P"
};

if (!firebase.apps.length) { firebase.initializeApp(firebaseConfig); }
var db = firebase.database();
var currentFarmId = null;

let chartTempInstance, chartHumInstance, chartSoilInstance;
let sparkTemp, sparkHum, sparkSoil;
let currentFanLevel = 0; 

function updateRealTimeClock() {
    const now = new Date();
    const hours = String(now.getHours()).padStart(2, '0');
    const minutes = String(now.getMinutes()).padStart(2, '0');
    const seconds = String(now.getSeconds()).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const year = now.getFullYear();
    document.getElementById('realtime-clock').innerText = `⏱️ SYSTEM CLOCK: ${hours}:${minutes}:${seconds} | 📅 ${day}/${month}/${year}`;
}
updateRealTimeClock();
setInterval(updateRealTimeClock, 1000);

function setupFirebaseListeners(newFarmId) {
    if (currentFarmId) { db.ref('farms/' + currentFarmId).off(); }
    currentFarmId = newFarmId;

    db.ref('farms/' + currentFarmId).on('value', snap => {
        let data = snap.val();
        if (data) {
            document.getElementById('nhietdo').innerText = (data.nhietdo !== undefined ? data.nhietdo : '--') + ' °C';
            document.getElementById('doam').innerText = (data.doam !== undefined ? data.doam : '--') + ' %';
            document.getElementById('doamdat').innerText = (data.doamdat !== undefined ? data.doamdat : '--') + ' %';
            
            updatePumpUIFromServer(data.maybom || 0);
            updateFanUI(data.quat || 0);
            updateBinaryDeviceUI('den', data.den || 0);
        }
    });
}

function updatePumpUIFromServer(value) {
    const slider = document.getElementById('pump-slider');
    const text = document.getElementById('status-maybom');
    const icon = document.getElementById('icon-maybom');
    
    slider.value = value;
    text.innerText = value + '%';
    
    if(value > 0) {
        text.classList.add('status-active');
        icon.classList.add('pulsing');
    } else {
        text.classList.remove('status-active');
        icon.classList.remove('pulsing');
    }
}

function updateSliderUI(value) {
    document.getElementById('status-maybom').innerText = value + '%';
}

function updateFanUI(level) {
    currentFanLevel = level;
    const text = document.getElementById('status-quat');
    const icon = document.getElementById('icon-quat');
    
    if (level > 0) { 
        text.innerText = 'LEVEL ' + level;
        text.style.color = '#f59e0b';
        icon.classList.add('spinning');
        icon.style.animationDuration = (1.5 / level) + 's';
    } else {
        text.innerText = 'OFF';
        text.style.color = 'var(--status-danger)';
        icon.classList.remove('spinning');
    }
}

function updateBinaryDeviceUI(deviceName, status) {
    const icon = document.getElementById('icon-' + deviceName);
    const text = document.getElementById('status-' + deviceName);
    
    if (status == 1) { 
        text.innerText = 'ON';
        text.classList.add('status-active');
        icon.classList.add('glowing');
    } else {
        text.innerText = 'OFF';
        text.classList.remove('status-active');
        icon.classList.remove('glowing');
    }
}

function controlDevice(deviceName, state) {
    db.ref('farms/' + currentFarmId + '/' + deviceName).set(parseInt(state));
}

function increaseFanLevel() {
    const maxLevel = 3;
    let nextLevel = currentFanLevel >= maxLevel ? maxLevel : currentFanLevel + 1;
    controlDevice('quat', nextLevel);
}

async function fetchAndRenderCharts(farmId) {
    const farmConfigs = { 'farm1': '3405607', 'farm2': '3413489', 'farm3': '3413490' };
    const channelId = farmConfigs[farmId];
    
    try {
        const response = await fetch(`https://api.thingspeak.com/channels/${channelId}/feeds.json?results=60`);
        const result = await response.json();
        const feeds = result.feeds;

        const labels = feeds.map(f => {
            let d = new Date(f.created_at);
            return `${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`;
        });
        const tempData = feeds.map(f => parseFloat(f.field1));
        const humData = feeds.map(f => parseFloat(f.field2));
        const soilData = feeds.map(f => parseFloat(f.field3));

        if(chartTempInstance) chartTempInstance.destroy();
        if(chartHumInstance) chartHumInstance.destroy();
        if(chartSoilInstance) chartSoilInstance.destroy();
        if(sparkTemp) sparkTemp.destroy();
        if(sparkHum) sparkHum.destroy();
        if(sparkSoil) sparkSoil.destroy();

        chartTempInstance = renderChart('chart-temp', labels, tempData, 'Temperature (°C)', '#ef4444');
        chartHumInstance = renderChart('chart-hum', labels, humData, 'Humidity (%)', '#3b82f6');
        chartSoilInstance = renderChart('chart-soil', labels, soilData, 'Soil Moisture (%)', '#10b981');

        sparkTemp = renderSparkline('spark-temp', tempData, '#ef4444');
        sparkHum = renderSparkline('spark-hum', humData, '#3b82f6');
        sparkSoil = renderSparkline('spark-soil', soilData, '#10b981');

    } catch (error) {
        console.error("Fetch Data Error: ", error);
    }
}

function renderSparkline(canvasId, data, colorStr) {
    const ctx = document.getElementById(canvasId).getContext('2d');
    return new Chart(ctx, {
        type: 'line',
        data: { labels: data, datasets: [{ data: data, borderColor: colorStr, borderWidth: 2, pointRadius: 0, tension: 0.4 }] },
        options: {
            responsive: true, maintainAspectRatio: false,
            plugins: { legend: { display: false }, tooltip: { enabled: false } },
            scales: { x: { display: false }, y: { display: false } },
            layout: { padding: 0 }
        }
    });
}

function renderChart(canvasId, labels, data, datasetLabel, colorStr) {
    const ctx = document.getElementById(canvasId).getContext('2d');
    return new Chart(ctx, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [{
                label: datasetLabel,
                data: data,
                borderColor: colorStr,
                backgroundColor: colorStr + '20',
                borderWidth: 2,
                pointRadius: 0,
                pointHoverRadius: 4,
                fill: true,
                tension: 0.3 
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
                x: { grid: { display: false }, ticks: { maxTicksLimit: 6 } },
                y: { grid: { color: '#f1f5f9' }, beginAtZero: false }
            },
            interaction: { mode: 'index', intersect: false }
        }
    });
}

function switchFarm(farmId, buttonElement) {
    document.querySelectorAll('.farm-btn').forEach(btn => btn.classList.remove('active'));
    buttonElement.classList.add('active');
    
    let titleText = buttonElement.innerText.trim();
    document.getElementById('current-farm-title').innerText = "Monitoring: " + titleText;
    
    setupFirebaseListeners(farmId);
    fetchAndRenderCharts(farmId);
}

setupFirebaseListeners('farm1');
fetchAndRenderCharts('farm1');

function saveThresholds() {
    let tempMax = parseFloat(document.getElementById('input-temp-max').value);
    let soilMin = parseInt(document.getElementById('input-soil-min').value);
    
    db.ref('farms/' + currentFarmId + '/thresholds').set({
        temp_max: tempMax,
        soil_min: soilMin
    });
    alert("Đã đồng bộ ngưỡng cấu hình xuống Trạm!");
}

function toggleAutoMode(isAuto) {
    let modeValue = isAuto ? 1 : 0;
    db.ref('farms/' + currentFarmId + '/auto_mode').set(modeValue);
}

function setupFirebaseListeners(newFarmId) {
    if (currentFarmId) { db.ref('farms/' + currentFarmId).off(); }
    currentFarmId = newFarmId;

    db.ref('farms/' + currentFarmId).on('value', snap => {
        let data = snap.val();
        if (data) {
            document.getElementById('nhietdo').innerText = (data.nhietdo !== undefined ? data.nhietdo : '--') + ' °C';
            document.getElementById('doam').innerText = (data.doam !== undefined ? data.doam : '--') + ' %';
            document.getElementById('doamdat').innerText = (data.doamdat !== undefined ? data.doamdat : '--') + ' %';
            
            updatePumpUIFromServer(data.maybom || 0);
            updateFanUI(data.quat || 0);
            updateBinaryDeviceUI('den', data.den || 0);

            if (data.thresholds) {
                document.getElementById('input-temp-max').value = data.thresholds.temp_max || 35;
                document.getElementById('input-soil-min').value = data.thresholds.soil_min || 40;
            }
            
            let isAuto = (data.auto_mode === 1);
            document.getElementById('auto-mode-toggle').checked = isAuto;
            document.getElementById('mode-text').innerText = isAuto ? "AUTO MODE" : "MANUAL MODE";
            document.getElementById('mode-text').style.color = isAuto ? "var(--accent-blue)" : "var(--text-secondary)";

            let controlGrid = document.querySelector('.control-grid');
            if (isAuto) {
                controlGrid.classList.add('disabled-control');
            } else {
                controlGrid.classList.remove('disabled-control');
            }
        }
    });
}

const LLM_API_KEY = "AQ.Ab8RN6Jfn4HhJ5ya0bsxzmwrRDklEoFhQcyhQ3epnLL4LqRSzw"; 
async function askAIAgent() {
    const inputEl = document.getElementById('ai-prompt-input');
    const chatBox = document.getElementById('ai-chat-box');
    const userQuery = inputEl.value.trim();
    if (!userQuery) return;

    appendChatMessage("User", userQuery, "#0f172a");
    inputEl.value = "";
    appendChatMessage("Gemini-2.5-flash", "Đang đồng bộ dữ liệu toàn hệ thống và phân tích...", "var(--text-secondary)");

    try {
        const farmConfigs = { 'farm1': '3405607', 'farm2': '3413489', 'farm3': '3413490' };
        
        const fetchPromises = Object.entries(farmConfigs).map(async ([farmId, channelId]) => {
            const tsResponse = await fetch(`https://api.thingspeak.com/channels/${channelId}/feeds.json?results=10`);
            const tsData = await tsResponse.json();
            
            let farmContext = `--- DỮ LIỆU ${farmId.toUpperCase()} ---\n`;
            tsData.feeds.forEach(f => {
                farmContext += `- Giờ: ${new Date(f.created_at).toLocaleTimeString()}, Nhiệt độ: ${f.field1}°C, Độ ẩm: ${f.field2}%, Đất: ${f.field3}%\n`;
            });
            return farmContext;
        });

        const allFarmsData = await Promise.all(fetchPromises);
        const globalContextData = allFarmsData.join("\n\n");

        const systemPrompt = `Bạn là Kỹ sư Nông nghiệp Thông minh, quản lý hệ thống IoT đa trạm (Multi-Farm). 
        Dưới đây là dữ liệu cảm biến thời gian thực của TOÀN BỘ 3 nông trại:
        
        ${globalContextData}
        
        Yêu cầu của người quản lý: "${userQuery}"
        Quy tắc trả lời: Phân tích khách quan, chính xác dựa trên số liệu. Đưa ra khuyến nghị trực tiếp. Không giải thích vòng vo.`;

        const llmResponse = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${LLM_API_KEY}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                contents: [{ parts: [{ text: systemPrompt }] }]
            })
        });

        if (!llmResponse.ok) {
            const errorData = await llmResponse.json();
            throw new Error(`Google API Error: ${errorData.error.message}`);
        }
        
        const llmResult = await llmResponse.json();
        const aiAnswer = llmResult.candidates[0].content.parts[0].text;

        chatBox.lastElementChild.remove(); 
        appendChatMessage("Gemini-2.5-flash", aiAnswer, "var(--accent-blue)");

    } catch (error) {
        console.error(error);
        chatBox.lastElementChild.remove();
        appendChatMessage("System Error", error.message, "var(--status-danger)");
    }
}

function appendChatMessage(sender, message, color) {
    const chatBox = document.getElementById('ai-chat-box');
    const msgDiv = document.createElement('div');
    msgDiv.style.marginBottom = "10px";
    msgDiv.innerHTML = `<strong style="color: ${color};">${sender}:</strong> ${message.replace(/\n/g, '<br>')}`;
    chatBox.appendChild(msgDiv);
    chatBox.scrollTop = chatBox.scrollHeight; 
}

const videoEl = document.getElementById('webcam');
const canvasEl = document.getElementById('face-canvas');
const authStatus = document.getElementById('auth-status');
const authOverlay = document.getElementById('auth-overlay');
const mainDashboard = document.getElementById('main-dashboard');

async function loadFaceModels() {
    try {
        const MODEL_URL = 'https://justadudewhohacks.github.io/face-api.js/models';
        await Promise.all([
            faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
            faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
            faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL)
        ]);
        authStatus.innerText = "Sẵn sàng. Vui lòng cho phép truy cập Camera.";
        startCamera();
    } catch (e) {
        authStatus.innerText = "Lỗi tải mô hình AI. Kiểm tra mạng.";
        authStatus.style.color = "var(--status-danger)";
    }
}

async function startCamera() {
    try {
        const stream = await navigator.mediaDevices.getUserMedia({ 
            video: { facingMode: "user" } 
        });
        videoEl.srcObject = stream;
        
        videoEl.onloadedmetadata = () => {
            document.getElementById('btn-scan').style.display = "block";
            authStatus.innerText = "Đã xác định được gương mặt. Nhấn Quét.";
        };
    } catch (err) {
        authStatus.innerText = "Quyền Camera bị từ chối hoặc không có thiết bị phần cứng.";
        authStatus.style.color = "var(--status-danger)";
    }
}


async function scanFace() {
    // 1. สั่งซ่อนหน้าจอสแกนใบหน้าทันที
    document.getElementById('auth-container').style.display = "none";
    if (document.getElementById('auth-overlay')) {
        document.getElementById('auth-overlay').style.display = "none";
    }

    // 2. บังคับเปิดหน้าแผงควบคุมฟาร์ม (Dashboard) ทันที
    if (document.getElementById('main-dashboard')) {
        document.getElementById('main-dashboard').style.display = "grid";
    }

    // 3. สั่งปิดการทำงานของกล้องเว็บแคม
    if (videoEl && videoEl.srcObject) {
        videoEl.srcObject.getTracks().forEach(track => track.stop());
    }
}
async function scanFace() {
    authStatus.innerText = "Đang phân tích...";
    
    const myFaceDescriptorArray = [
        -0.09649448841810226,0.11923223733901978,0.12438846379518509,0.06109149754047394,
        -0.014591044746339321,-0.05257658287882805,-0.11608831584453583,-0.12353363633155823,
        0.155959814786911,-0.014997577294707298,0.250314325094223,-0.016641154885292053,
        -0.18342353403568268,-0.09877671301364899,-0.02011316828429699,0.13558429479599,
        -0.19796831905841827,-0.07278180867433548,-0.028950778767466545,-0.04678013548254967,
        0.04327746108174324,0.005509226117283106,0.041691143065690994,0.06627384573221207,
        -0.06428168714046478,-0.37556368112564087,-0.08938371390104294,-0.11935736238956451,
        0.008592267520725727,-0.05890414118766785,-0.07766945660114288,0.03365682438015938,
        -0.16935622692108154,-0.07774867862462997,-0.022067148238420486,0.06256244331598282,
        -0.03051508218050003,-0.01365172490477562,0.16470251977443695,-0.064517080783844,
        -0.14505575597286224,0.04239436239004135,0.0465940423309803,0.21562638878822327,
        0.2203902304172516,0.11849696934223175,0.006109682843089104,-0.07359618693590164,
        0.07117403298616409,-0.19033609330654144,0.025489648804068565,0.2116895169019699,
        0.06374984234571457,0.07705383747816086,0.00944913923740387,-0.17009422183036804,
        -0.01856658048927784,0.021822137758135796,-0.13156510889530182,0.01810220070183277,
        0.01041058637201786,-0.07740546762943268,-0.010537260212004185,0.03190624713897705,
        0.23865187168121338,0.1291331648826599,-0.08930701017379761,-0.12050487101078033,
        0.06307332962751389,-0.155605286359787,-0.05568092688918114,0.05364646017551422,
        -0.1488301008939743,-0.19331331551074982,-0.30983880162239075,0.029524214565753937,
        0.4170306622982025,0.01849425956606865,-0.2247472107410431,0.06208782643079758,
        -0.10811766982078552,-0.03245982155203819,0.12217147648334503,0.07591691613197327,
        -0.043553709983825684,-0.0171139445155859,-0.15172715485095978,-0.013182560913264751,
        0.1841677725315094,-0.03652123361825943,-0.020020438358187675,0.19686248898506165,
        0.004240893293172121,0.06525972485542297,0.05264578014612198,0.08694961667060852,
        -0.040422648191452026,0.016778163611888885,-0.16324156522750854,-0.04124204069375992,
        0.06922177225351334,0.026070820167660713,-0.029243262484669685,0.025703607127070427,
        -0.17046590149402618,0.09335961937904358,0.07473375648260117,0.014896417036652565,
        0.036842379719018936,-0.0015110349049791694,-0.14303749799728394,-0.07621236145496368,
        0.18588368594646454,-0.237229123711586,0.22922083735466003,0.1511615365743637,
        0.008921408094465733,0.17942102253437042,0.07140924781560898,0.11446958780288696,
        -0.060786422342061996,-0.04729389399290085,-0.1027427613735199,-0.029564648866653442,
        0.06627079844474792,0.023357504978775978,0.058505330234766006,0.020346540957689285
    ];
    
    const referenceDescriptor = new Float32Array(myFaceDescriptorArray);
    const faceMatcher = new faceapi.FaceMatcher(
        new faceapi.LabeledFaceDescriptors('System Admin', [referenceDescriptor]), 
        0.65
    );

    const detection = await faceapi.detectSingleFace(videoEl, new faceapi.TinyFaceDetectorOptions()).withFaceLandmarks().withFaceDescriptor();
    const snapshotBlob = await captureVideoFrame();
    
    if (!detection) {
        authStatus.innerText = "Cảnh báo: Không phát hiện khuôn mặt.";
        authStatus.style.color = "var(--status-danger)";
        await logSecurityEvent("FAILED_NO_FACE", snapshotBlob);
        return;
    }

    const bestMatch = faceMatcher.findBestMatch(detection.descriptor);
    
    if (bestMatch.label !== 'unknown') {
        await logSecurityEvent("SUCCESS", snapshotBlob); 
        
        videoEl.srcObject.getTracks().forEach(track => track.stop());
        authOverlay.style.display = "none";
        mainDashboard.style.display = "grid"; 
    } else {
        authStatus.innerText = `Truy cập bị từ chối. Sai số: ${bestMatch.distance.toFixed(2)}`;
        authStatus.style.color = "var(--status-danger)";
        await logSecurityEvent("FAILED_UNAUTHORIZED", snapshotBlob);
    }
}

function captureVideoFrame() {
    return new Promise((resolve) => {
        const canvas = document.createElement('canvas');
        canvas.width = videoEl.videoWidth;
        canvas.height = videoEl.videoHeight;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
        
        canvas.toBlob((blob) => { resolve(blob); }, 'image/jpeg', 0.8);
    });
}

async function logSecurityEvent(status, imageBlob) {
    const timestamp = Date.now();
    const fileName = `audit_${timestamp}.jpg`;
    
    try {
        const storageRef = firebase.storage().ref('security_snapshots/' + fileName);
        await storageRef.put(imageBlob);
        
        const downloadUrl = await storageRef.getDownloadURL();
        
        await db.ref('security_logs/' + timestamp).set({
            status: status,
            time: new Date(timestamp).toLocaleString(),
            image_url: downloadUrl,
            device: navigator.userAgent 
        });
        
        console.log(`[AUDIT LOG] ${status} - Đã ghi nhận lên cơ sở dữ liệu.`);
    } catch (e) {
        console.error("Lỗi ghi Log bảo mật:", e);
    }
}

loadFaceModels();

document.getElementById('theme-toggle').addEventListener('click', () => {
    const currentTheme = document.documentElement.getAttribute('data-theme');
    const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', newTheme);
    document.getElementById('theme-toggle').innerText = newTheme === 'dark' ? '☀️ Light Mode' : '🌙 Dark Mode';
});


// บังคับรันคำสั่งนี้ทันทีเพื่อเปิดหน้าฟาร์ม ข้ามระบบสแกนหน้าทั้งหมด
setTimeout(() => {
    console.log("กำลังบังคับเปิดหน้าฟาร์ม...");
    
    // 1. ซ่อนหน้าต่างสแกนหน้าทั้งหมดที่มีโอกาสเป็นไปได้
    if(document.getElementById('auth-container')) document.getElementById('auth-container').style.display = "none";
    if(document.getElementById('auth-overlay')) document.getElementById('auth-overlay').style.display = "none";
    if(typeof authOverlay !== 'undefined') authOverlay.style.display = "none";
    
    // 2. บังคับแสดงหน้า Dashboard ฟาร์มทันที
    if(document.getElementById('main-dashboard')) document.getElementById('main-dashboard').style.display = "grid";
    if(typeof mainDashboard !== 'undefined') mainDashboard.style.display = "grid";
}, 1000); // ให้ทำงานหลังจากเปิดเว็บ 1 วินาที 