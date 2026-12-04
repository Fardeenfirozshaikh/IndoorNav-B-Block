/**
 * timetable.js
 * Smart Lecture Reminder & Timetable Integration
 * 
 * Institution: Anjuman-I-Islam's Kalsekar Technical Campus (AIKTC)
 * Department: Computer Engineering / AIML
 * Class: TE AIML (Third Year Artificial Intelligence & Machine Learning)
 * Class Teacher: Prof. Vrushali Thakur
 * Default Classrooms: LH-B316, LH-B408
 */

const TIMETABLE_CONFIG = {
    institution: "Anjuman-I-Islam's Kalsekar Technical Campus",
    className: "TE AIML",
    classTeacher: "Prof. Vrushali Thakur",
    defaultRooms: ["LH-B316", "LH-B408"],
    effectiveDate: "2026-06-22"
};

// Room mapping to B-Block layout nodes (in presets/college.json)
const ROOM_MAP = {
    "LH-B202": { id: "B-202", name: "Classroom B-202", floor: 1, floorLabel: "1st Floor" },
    "LH-B206A": { id: "B-206A", name: "Classroom B-206A", floor: 1, floorLabel: "1st Floor" },
    "LH-B207": { id: "B-207B", name: "Civil Project Lab B-207", floor: 1, floorLabel: "1st Floor" },
    "PR LAB-B207": { id: "B-207B", name: "Project Lab B-207", floor: 1, floorLabel: "1st Floor" },
    "LH-B210": { id: "B-210", name: "Classroom B-210", floor: 1, floorLabel: "1st Floor" },
    "LH-B213": { id: "B-213", name: "Classroom B-213", floor: 1, floorLabel: "1st Floor" },
    "MECH LAB-B114": { id: "B-114", name: "SOM / Mech Lab B-114", floor: 0, floorLabel: "Ground Floor" },

    "LH-B301": { id: "B-301", name: "ECE CR1", floor: 2, floorLabel: "2nd Floor" },
    "LH-B302": { id: "B-302", name: "ECE CR2", floor: 2, floorLabel: "2nd Floor" },
    "LH-B308": { id: "B-308", name: "FE CR1", floor: 2, floorLabel: "2nd Floor" },
    "DIGITAL LAB-B309": { id: "B-307", name: "Digital / ECE Lab", floor: 2, floorLabel: "2nd Floor" },
    "SP LAB-B311": { id: "B-311", name: "ECS Lab 5 (SP Lab)", floor: 2, floorLabel: "2nd Floor" },
    "LH-B314": { id: "B-314", name: "ECS Project Lab", floor: 2, floorLabel: "2nd Floor" },
    "LH-B316": { id: "B-316", name: "Classroom B-316", floor: 2, floorLabel: "2nd Floor" },

    "AIML LAB-B401": { id: "B-401", name: "CSE AIML Lab 1", floor: 3, floorLabel: "3rd Floor" },
    "DE LAB-B402": { id: "B-402", name: "CSE DS Lab (DE Lab)", floor: 3, floorLabel: "3rd Floor" },
    "LH-B405": { id: "B-405", name: "Classroom B-405", floor: 3, floorLabel: "3rd Floor" },
    "LH-B406": { id: "B-406", name: "Classroom B-406", floor: 3, floorLabel: "3rd Floor" },
    "LH-B407": { id: "B-407", name: "Classroom B-407", floor: 3, floorLabel: "3rd Floor" },
    "LH-B408": { id: "B-408", name: "Classroom B-408", floor: 3, floorLabel: "3rd Floor" },
    "LH-B409": { id: "B-409", name: "Seminar Hall B-409", floor: 3, floorLabel: "3rd Floor" },
    "DBA LAB-B417": { id: "B-417", name: "Database & Analytics Lab", floor: 3, floorLabel: "3rd Floor" },

    // A-Wing Labs connected via Ground entrance
    "BDA LAB-A411": { id: "GF-ENT", name: "BDA Lab (A-411, A-Wing via Entrance)", floor: 0, floorLabel: "A-Wing via GF" },
    "BI LAB-A412": { id: "GF-ENT", name: "BI Lab (A-412, A-Wing via Entrance)", floor: 0, floorLabel: "A-Wing via GF" },
    "PS LAB-A414": { id: "GF-ENT", name: "PS Lab (A-414, A-Wing via Entrance)", floor: 0, floorLabel: "A-Wing via GF" }
};

// Subjects catalogue
const SUBJECTS = {
    "DL": { name: "Deep Learning", color: "#6366f1" },
    "RL": { name: "Reinforcement Learning", color: "#10b981" },
    "CN": { name: "Computer Networks", color: "#06b6d4" },
    "VSLC": { name: "Value / Skill Lab Course", color: "#ec4899" },
    "PE-I": { name: "Professional Elective I", color: "#f59e0b" },
    "CPD-III": { name: "Career & Professional Dev III", color: "#8b5cf6" },
    "OE-II": { name: "Open Elective II", color: "#14b8a6" },
    "MDM3": { name: "Multidisciplinary Minor 3", color: "#f97316" }
};

// Weekly Schedule: Day 1 (Monday) to Day 6 (Saturday)
// Times in 24h format (HH:MM)
const TIMETABLE_SCHEDULE = [
    // 0: Sunday (Off)
    [],

    // 1: Monday
    [
        {
            start: "08:15", end: "10:15",
            subject: "VSLC / DL Lab",
            type: "lab",
            batch: "Batch 1 & 3",
            batches: [
                { batch: 1, subject: "VSLC", faculty: "CM", roomKey: "DE LAB-B402" },
                { batch: 3, subject: "DL", faculty: "VG", roomKey: "BI LAB-A412" }
            ],
            faculty: "CM / VG",
            roomKey: "DE LAB-B402",
            desc: "Batch 1: VSLC in DE Lab (B-402) | Batch 3: DL in BI Lab (A-412)"
        },
        {
            start: "10:15", end: "12:15",
            subject: "MDM3 (Theory Groups)",
            type: "theory",
            batch: "all",
            groupOptions: [
                { group: "ECS (Grp 1)", faculty: "UM", roomKey: "LH-B210" },
                { group: "ECE (Grp 2)", faculty: "SK", roomKey: "LH-B409" },
                { group: "CE (Grp 3)", faculty: "SH", roomKey: "PR LAB-B207" },
                { group: "ME (Grp 4)", faculty: "ZM", roomKey: "LH-B406" }
            ],
            faculty: "UM / SK / SH / ZM",
            roomKey: "LH-B210",
            desc: "Multidisciplinary Minor: ECS (B-210), ECE (B-409), CE (B-207), ME (B-406)"
        },
        {
            start: "12:15", end: "13:15",
            subject: "Lunch Break",
            type: "break",
            batch: "all",
            faculty: "—",
            roomKey: "GF-ENT",
            desc: "1 Hour Recess / Lunch Break"
        },
        {
            start: "13:15", end: "14:15",
            subject: "PE-I",
            type: "theory",
            batch: "all",
            faculty: "NA / IS",
            roomKey: "LH-B409",
            altRoomKey: "LH-B308",
            desc: "Professional Elective I in LH-B409 / LH-B308"
        },
        {
            start: "14:15", end: "16:15",
            subject: "VSLC Lab (Batch 2)",
            type: "lab",
            batch: "Batch 2",
            faculty: "CM",
            roomKey: "PS LAB-A414",
            desc: "Batch 2: VSLC in PS Lab (A-414)"
        }
    ],

    // 2: Tuesday
    [
        {
            start: "09:15", end: "10:15",
            subject: "PE-I",
            type: "theory",
            batch: "all",
            faculty: "NA / IS",
            roomKey: "LH-B316",
            altRoomKey: "LH-B405",
            desc: "Professional Elective I in LH-B316 / LH-B405"
        },
        {
            start: "10:15", end: "11:15",
            subject: "MDM3 (Theory Groups)",
            type: "theory",
            batch: "all",
            groupOptions: [
                { group: "ECS (Grp 1)", faculty: "UM", roomKey: "LH-B406" },
                { group: "ECE (Grp 2)", faculty: "SK", roomKey: "LH-B409" },
                { group: "CE (Grp 3)", faculty: "SH", roomKey: "PR LAB-B207" },
                { group: "ME (Grp 4)", faculty: "ZM", roomKey: "LH-B314" }
            ],
            faculty: "UM / SK / SH / ZM",
            roomKey: "LH-B406",
            desc: "MDM3: ECS (B-406), ECE (B-409), CE (B-207), ME (B-314)"
        },
        {
            start: "11:15", end: "12:15",
            subject: "RL",
            type: "theory",
            batch: "all",
            faculty: "VT (Prof. Vrushali Thakur)",
            roomKey: "LH-B202",
            desc: "Reinforcement Learning lecture in LH-B202"
        },
        {
            start: "12:15", end: "13:15",
            subject: "Lunch Break",
            type: "break",
            batch: "all",
            faculty: "—",
            roomKey: "GF-ENT",
            desc: "1 Hour Recess / Lunch Break"
        },
        {
            start: "13:15", end: "14:15",
            subject: "CN",
            type: "theory",
            batch: "all",
            faculty: "YA",
            roomKey: "LH-B409",
            desc: "Computer Networks lecture in LH-B409"
        },
        {
            start: "14:15", end: "16:15",
            subject: "MDM3 (Practical Groups)",
            type: "lab",
            batch: "all",
            groupOptions: [
                { group: "ECS (PR Grp 2)", faculty: "BN", roomKey: "SP LAB-B311" },
                { group: "ECE (PR Grp 3)", faculty: "PP", roomKey: "DIGITAL LAB-B309" },
                { group: "ME (PR Grp 4)", faculty: "AG", roomKey: "MECH LAB-B114" },
                { group: "CE (PR Grp 5)", faculty: "SH", roomKey: "PR LAB-B207" }
            ],
            faculty: "BN / PP / AG / SH",
            roomKey: "SP LAB-B311",
            desc: "MDM3 Practicals: SP Lab (B-311), Digital Lab (B-307), Mech Lab (B-114), CE Lab (B-207)"
        }
    ],

    // 3: Wednesday
    [
        {
            start: "08:15", end: "10:15",
            subject: "CN / DL / VSLC Lab",
            type: "lab",
            batch: "All Batches",
            batches: [
                { batch: 1, subject: "CN", faculty: "YA", roomKey: "DE LAB-B402" },
                { batch: 2, subject: "DL", faculty: "VG", roomKey: "BDA LAB-A411" },
                { batch: 3, subject: "VSLC", faculty: "CM", roomKey: "BI LAB-A412" }
            ],
            faculty: "YA / VG / CM",
            roomKey: "DE LAB-B402",
            desc: "Batch 1: CN (B-402) | Batch 2: DL (A-411) | Batch 3: VSLC (A-412)"
        },
        {
            start: "10:15", end: "11:15",
            subject: "CPD-III",
            type: "theory",
            batch: "all",
            faculty: "TQ",
            roomKey: "LH-B407",
            desc: "Career & Professional Development III in LH-B407"
        },
        {
            start: "11:15", end: "12:15",
            subject: "RL",
            type: "theory",
            batch: "all",
            faculty: "VT (Prof. Vrushali Thakur)",
            roomKey: "LH-B407",
            desc: "Reinforcement Learning lecture in LH-B407"
        },
        {
            start: "12:15", end: "13:15",
            subject: "Lunch Break",
            type: "break",
            batch: "all",
            faculty: "—",
            roomKey: "GF-ENT",
            desc: "1 Hour Recess / Lunch Break"
        },
        {
            start: "13:15", end: "14:15",
            subject: "DL",
            type: "theory",
            batch: "all",
            faculty: "VG",
            roomKey: "LH-B409",
            desc: "Deep Learning lecture in LH-B409"
        },
        {
            start: "14:15", end: "16:15",
            subject: "OE-II",
            type: "theory",
            batch: "all",
            faculty: "PJ / HD / JM / SN / RK / NS / RT / GM",
            roomKey: "LH-B316",
            altRooms: ["LH-B302", "LH-B210", "LH-B206A", "LH-B409", "LH-B301", "LH-B213"],
            desc: "Open Elective II across classrooms (Default: LH-B316)"
        }
    ],

    // 4: Thursday
    [
        {
            start: "09:15", end: "10:15",
            subject: "CPD-III",
            type: "theory",
            batch: "all",
            faculty: "TQ",
            roomKey: "LH-B316",
            desc: "Career & Professional Development III in LH-B316"
        },
        {
            start: "10:15", end: "12:15",
            subject: "VSLC / CN Lab",
            type: "lab",
            batch: "Batch 1 & 2",
            batches: [
                { batch: 1, subject: "VSLC", faculty: "CM", roomKey: "PS LAB-A414" },
                { batch: 2, subject: "CN", faculty: "YA", roomKey: "DE LAB-B402" }
            ],
            faculty: "CM / YA",
            roomKey: "DE LAB-B402",
            desc: "Batch 1: VSLC in PS Lab (A-414) | Batch 2: CN in DE Lab (B-402)"
        },
        {
            start: "12:15", end: "13:15",
            subject: "Lunch Break",
            type: "break",
            batch: "all",
            faculty: "—",
            roomKey: "GF-ENT",
            desc: "1 Hour Recess / Lunch Break"
        },
        {
            start: "13:15", end: "14:15",
            subject: "CN",
            type: "theory",
            batch: "all",
            faculty: "YA",
            roomKey: "LH-B405",
            desc: "Computer Networks lecture in LH-B405"
        },
        {
            start: "14:15", end: "16:15",
            subject: "MDM3 (PR Group 1)",
            type: "lab",
            batch: "Group 1",
            faculty: "BN",
            roomKey: "SP LAB-B311",
            desc: "MDM3 ECS Practical Group 1 in SP Lab (B-311)"
        },
        {
            start: "16:15", end: "18:15",
            subject: "VSLC Lab (Batch 3)",
            type: "lab",
            batch: "Batch 3",
            faculty: "CM",
            roomKey: "BI LAB-A412",
            desc: "Batch 3: VSLC in BI Lab (A-412)"
        }
    ],

    // 5: Friday
    [
        {
            start: "08:15", end: "10:15",
            subject: "DL / VSLC / CN Lab",
            type: "lab",
            batch: "All Batches",
            batches: [
                { batch: 1, subject: "DL", faculty: "VG", roomKey: "BDA LAB-A411" },
                { batch: 2, subject: "VSLC", faculty: "CM", roomKey: "DE LAB-B402" },
                { batch: 3, subject: "CN", faculty: "YA", roomKey: "DBA LAB-B417" }
            ],
            faculty: "VG / CM / YA",
            roomKey: "DE LAB-B402",
            desc: "Batch 1: DL (A-411) | Batch 2: VSLC (B-402) | Batch 3: CN (B-417)"
        },
        {
            start: "10:15", end: "11:15",
            subject: "PE-I",
            type: "theory",
            batch: "all",
            faculty: "NA / IS",
            roomKey: "LH-B206A",
            altRoomKey: "LH-B314",
            desc: "Professional Elective I in LH-B206A / LH-B314"
        },
        {
            start: "11:15", end: "12:15",
            subject: "DL",
            type: "theory",
            batch: "all",
            faculty: "VG",
            roomKey: "LH-B206A",
            desc: "Deep Learning lecture in LH-B206A"
        },
        {
            start: "12:15", end: "13:15",
            subject: "Lunch Break",
            type: "break",
            batch: "all",
            faculty: "—",
            roomKey: "GF-ENT",
            desc: "1 Hour Recess / Lunch Break"
        },
        {
            start: "13:15", end: "15:15",
            subject: "PE-I Lab / Practical",
            type: "lab",
            batch: "all",
            faculty: "IS / NA",
            roomKey: "AIML LAB-B401",
            altRoomKey: "DE LAB-B402",
            desc: "PE-I Lab in AIML Lab (B-401) & DE Lab (B-402)"
        }
    ],

    // 6: Saturday
    []
];

// --- State Management ---
let userBatch = localStorage.getItem("user_tt_batch") || "all"; // 'all', 1, 2, 3
let userMDM = localStorage.getItem("user_tt_mdm") || "all";
let simulatedDate = null; // null = use real local time; Date object = simulation mode
let lastNotifiedLectureKey = null;
let reminderAudioEnabled = localStorage.getItem("user_tt_audio") === "true";

// Helper: Convert "HH:MM" string to minutes from midnight
function timeToMinutes(timeStr) {
    const [h, m] = timeStr.split(":").map(Number);
    return h * 60 + m;
}

// Helper: Convert minutes from midnight to readable "hh:mm AM/PM"
function formatMinutes(mins) {
    let h = Math.floor(mins / 60);
    const m = mins % 60;
    const ampm = h >= 12 ? "PM" : "AM";
    h = h % 12;
    if (h === 0) h = 12;
    return `${h}:${m.toString().padStart(2, "0")} ${ampm}`;
}

// Get effective current date & time (either real or simulated)
function getEffectiveDateTime() {
    return simulatedDate ? new Date(simulatedDate) : new Date();
}

/**
 * Resolves room details for a lecture item based on selected batch / group
 */
function resolveRoomForLecture(item) {
    let roomKey = item.roomKey;
    let faculty = item.faculty;
    let label = item.subject;

    if (item.batches && userBatch !== "all") {
        const batchNum = parseInt(userBatch, 10);
        const match = item.batches.find(b => b.batch === batchNum);
        if (match) {
            roomKey = match.roomKey;
            faculty = match.faculty;
            label = `${match.subject} (${item.subject})`;
        }
    } else if (item.groupOptions && userMDM !== "all") {
        const match = item.groupOptions.find(g => g.group.toLowerCase().includes(userMDM.toLowerCase()));
        if (match) {
            roomKey = match.roomKey;
            faculty = match.faculty;
        }
    }

    const roomInfo = ROOM_MAP[roomKey] || {
        id: roomKey,
        name: roomKey,
        floor: 0,
        floorLabel: "B-Block"
    };

    return {
        roomKey,
        roomId: roomInfo.id,
        roomName: roomInfo.name,
        floor: roomInfo.floor,
        floorLabel: roomInfo.floorLabel,
        faculty,
        label
    };
}

/**
 * Finds the current lecture (if in progress) and the next upcoming lecture
 */
function getCurrentAndNextLecture() {
    const now = getEffectiveDateTime();
    const currentDay = now.getDay(); // 0 = Sun, 1 = Mon, ..., 6 = Sat
    const currentMins = now.getHours() * 60 + now.getMinutes();

    const todayLectures = TIMETABLE_SCHEDULE[currentDay] || [];

    let currentLecture = null;
    let nextLecture = null;

    for (let i = 0; i < todayLectures.length; i++) {
        const item = todayLectures[i];
        const startMins = timeToMinutes(item.start);
        const endMins = timeToMinutes(item.end);

        if (currentMins >= startMins && currentMins < endMins) {
            currentLecture = { ...item, startMins, endMins };
        } else if (currentMins < startMins && !nextLecture) {
            nextLecture = { ...item, startMins, endMins };
        }
    }

    // If no next lecture today, find first lecture of upcoming scheduled day
    let tomorrowFirstLecture = null;
    let daysAhead = 1;
    if (!nextLecture) {
        for (let d = 1; d <= 6; d++) {
            const checkDay = (currentDay + d) % 7;
            const sched = TIMETABLE_SCHEDULE[checkDay] || [];
            if (sched.length > 0) {
                const first = sched[0];
                tomorrowFirstLecture = {
                    ...first,
                    dayIndex: checkDay,
                    daysAhead: d,
                    startMins: timeToMinutes(first.start),
                    endMins: timeToMinutes(first.end)
                };
                break;
            }
        }
    }

    return {
        currentDay,
        currentMins,
        currentLecture,
        nextLecture,
        tomorrowFirstLecture
    };
}

/**
 * Play gentle notification chime using Web Audio API (offline, zero-asset)
 */
function playReminderChime() {
    try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (!AudioContext) return;
        const ctx = new AudioContext();

        const notes = [523.25, 659.25, 783.99, 1046.50]; // C5, E5, G5, C6
        notes.forEach((freq, idx) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = "sine";
            osc.frequency.setValueAtTime(freq, ctx.currentTime + idx * 0.12);
            gain.gain.setValueAtTime(0.18, ctx.currentTime + idx * 0.12);
            gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.12 + 0.35);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(ctx.currentTime + idx * 0.12);
            osc.stop(ctx.currentTime + idx * 0.12 + 0.4);
        });
    } catch (e) {
        console.warn("Audio chime prevented or unsupported", e);
    }
}

/**
 * Updates the Smart Lecture Reminder card UI
 */
function updateLectureReminderWidget() {
    const card = document.getElementById("lecture-reminder-card");
    if (!card) return;

    const data = getCurrentAndNextLecture();
    const current = data.currentLecture;
    const next = data.nextLecture;
    const tomorrow = data.tomorrowFirstLecture;
    const currentMins = data.currentMins;

    const badge = document.getElementById("lr-status-badge");
    const title = document.getElementById("lr-title");
    const sub = document.getElementById("lr-subtitle");
    const time = document.getElementById("lr-time");
    const roomBadge = document.getElementById("lr-room-badge");
    const navBtn = document.getElementById("lr-nav-btn");
    const countdown = document.getElementById("lr-countdown");

    if (current && current.type !== "break") {
        // Class in progress!
        const resolved = resolveRoomForLecture(current);
        const minsLeft = current.endMins - currentMins;

        if (badge) {
            badge.className = "lr-badge happening";
            badge.innerHTML = `<span class="pulse-dot"></span> LIVE NOW`;
        }
        if (title) title.textContent = resolved.label;
        if (sub) sub.textContent = `Faculty: ${resolved.faculty}`;
        if (time) time.textContent = `${formatMinutes(current.startMins)} - ${formatMinutes(current.endMins)}`;
        if (roomBadge) {
            roomBadge.textContent = `${resolved.roomName} (${resolved.floorLabel})`;
            roomBadge.style.display = "inline-flex";
        }
        if (countdown) countdown.textContent = `${minsLeft} min${minsLeft === 1 ? "" : "s"} remaining`;

        if (navBtn) {
            navBtn.style.display = "inline-flex";
            navBtn.onclick = () => {
                if (typeof openPickupModal === "function") {
                    openPickupModal(resolved);
                } else {
                    navigateToRoom(resolved.roomId, resolved.floor);
                }
            };
        }
    } else if (next) {
        // Upcoming class today!
        const resolved = resolveRoomForLecture(next);
        const minsUntil = next.startMins - currentMins;

        if (badge) {
            badge.className = minsUntil <= 15 ? "lr-badge urgent" : "lr-badge upcoming";
            badge.innerHTML = minsUntil <= 15
                ? `<i data-lucide="bell-ring"></i> UPCOMING SOON`
                : `<i data-lucide="clock"></i> NEXT LECTURE`;
        }
        if (title) title.textContent = resolved.label;
        if (sub) sub.textContent = `Faculty: ${resolved.faculty}`;
        if (time) time.textContent = `${formatMinutes(next.startMins)} - ${formatMinutes(next.endMins)}`;
        if (roomBadge) {
            roomBadge.textContent = `${resolved.roomName} (${resolved.floorLabel})`;
            roomBadge.style.display = "inline-flex";
        }
        if (countdown) {
            countdown.textContent = minsUntil > 60
                ? `Starts in ${Math.floor(minsUntil / 60)}h ${minsUntil % 60}m`
                : `Starts in ${minsUntil} min${minsUntil === 1 ? "" : "s"}`;
        }

        if (navBtn) {
            navBtn.style.display = "inline-flex";
            navBtn.onclick = () => {
                if (typeof openPickupModal === "function") {
                    openPickupModal(resolved);
                } else {
                    navigateToRoom(resolved.roomId, resolved.floor);
                }
            };
        }

        // Smart alert triggering (<= 10 mins before class)
        const lectureKey = `${next.start}-${next.subject}`;
        if (minsUntil <= 10 && minsUntil > 0 && lastNotifiedLectureKey !== lectureKey) {
            lastNotifiedLectureKey = lectureKey;
            if (reminderAudioEnabled) playReminderChime();
            if (typeof showToast === "function") {
                showToast(`🔔 Upcoming in ${minsUntil}m: ${resolved.label} @ ${resolved.roomName}`);
            }
        }
    } else if (current && current.type === "break") {
        // Lunch break
        if (badge) {
            badge.className = "lr-badge break";
            badge.innerHTML = `🍱 LUNCH BREAK`;
        }
        if (title) title.textContent = "Lunch & Recess";
        if (sub) sub.textContent = "Take a break! Classes resume at 1:15 PM";
        if (time) time.textContent = "12:15 PM - 1:15 PM";
        if (roomBadge) roomBadge.style.display = "none";
        if (countdown) {
            const minsLeft = current.endMins - currentMins;
            countdown.textContent = `${minsLeft} mins left in break`;
        }
        if (navBtn) navBtn.style.display = "none";
    } else {
        // No more lectures today!
        if (badge) {
            badge.className = "lr-badge done";
            badge.innerHTML = `<i data-lucide="check-circle"></i> DAY COMPLETE`;
        }
        if (title) title.textContent = "No More Lectures Today";
        if (sub) {
            if (tomorrow) {
                const dayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
                const dayWord = tomorrow.daysAhead === 1 ? "Tomorrow" : dayNames[tomorrow.dayIndex];
                const resTom = resolveRoomForLecture(tomorrow);
                sub.textContent = `Next class: ${resTom.label} on ${dayWord} at ${formatMinutes(tomorrow.startMins)}`;
            } else {
                sub.textContent = "Enjoy your weekend / study time!";
            }
        }
        if (time) time.textContent = "—";
        if (roomBadge) roomBadge.style.display = "none";
        if (countdown) countdown.textContent = "All done";
        if (navBtn) navBtn.style.display = "none";
    }

    if (typeof safeCreateIcons === "function") safeCreateIcons();
}

/**
 * Navigate directly to room:
 * Sets destination to roomId, start to user's position or Entrance, switches floor, and calculates route!
 */
function navigateToRoom(roomId, targetFloor) {
    const endInput = document.getElementById("end-input");
    const startInput = document.getElementById("start-input");

    // Close timetable modal if open
    closeTimetableModal();

    // Ensure layout is college preset
    const layoutSelect = document.getElementById("layout-select");
    if (layoutSelect && layoutSelect.value !== "presets/college.json") {
        layoutSelect.value = "presets/college.json";
        if (typeof fetchLayout === "function") {
            fetchLayout("presets/college.json");
        }
    }

    if (endInput) {
        endInput.value = roomId;
    }

    if (startInput && !startInput.value.trim()) {
        // If start is empty, default to user position or Main Entrance
        if (typeof userPosition !== "undefined" && userPosition && userPosition.room) {
            startInput.value = userPosition.room;
        } else {
            startInput.value = "GF-ENT"; // Entrance Foyer
        }
    }

    // Switch to target floor
    if (typeof targetFloor !== "undefined" && targetFloor !== null) {
        if (typeof renderFloorMap === "function") {
            renderFloorMap(targetFloor);
            // Highlight floor button
            document.querySelectorAll(".floor-btn").forEach(b => {
                if (parseInt(b.getAttribute("data-floor"), 10) === targetFloor) {
                    b.classList.add("active");
                } else {
                    b.classList.remove("active");
                }
            });
        }
    }

    // Trigger calculation
    if (typeof calculateRoute === "function") {
        setTimeout(() => {
            calculateRoute();
            if (typeof showToast === "function") {
                showToast(`📍 Routing to ${roomId}...`);
            }
        }, 150);
    }
}

/**
 * Opens the Full Timetable Modal
 */
function openTimetableModal(selectedDay) {
    let modal = document.getElementById("timetable-modal");
    if (!modal) {
        createTimetableModalDOM();
        modal = document.getElementById("timetable-modal");
    }

    const effDate = getEffectiveDateTime();
    const dayToOpen = typeof selectedDay === "number" ? selectedDay : (effDate.getDay() === 0 ? 1 : effDate.getDay());

    renderTimetableDayView(dayToOpen);
    modal.style.display = "flex";
    if (typeof safeCreateIcons === "function") safeCreateIcons();
}

/**
 * Closes the Timetable Modal
 */
function closeTimetableModal() {
    const modal = document.getElementById("timetable-modal");
    if (modal) modal.style.display = "none";
}

/**
 * Renders the day view within the Timetable Modal
 */
function renderTimetableDayView(dayIndex) {
    const listContainer = document.getElementById("tt-lecture-list");
    if (!listContainer) return;

    // Highlight active day tab
    document.querySelectorAll(".tt-day-tab").forEach(tab => {
        const tabDay = parseInt(tab.getAttribute("data-day"), 10);
        if (tabDay === dayIndex) tab.classList.add("active");
        else tab.classList.remove("active");
    });

    const lectures = TIMETABLE_SCHEDULE[dayIndex] || [];
    listContainer.innerHTML = "";

    if (lectures.length === 0) {
        listContainer.innerHTML = `
            <div class="tt-empty-day">
                <i data-lucide="sun"></i>
                <p>No lectures scheduled for this day!</p>
                <span>Enjoy your break, study session, or project work.</span>
            </div>
        `;
        if (typeof safeCreateIcons === "function") safeCreateIcons();
        return;
    }

    lectures.forEach(item => {
        const resolved = resolveRoomForLecture(item);
        const card = document.createElement("div");
        card.className = `tt-item-card ${item.type}`;

        const isBreak = item.type === "break";
        const typeBadge = isBreak
            ? `<span class="tt-tag break">Break</span>`
            : item.type === "lab"
                ? `<span class="tt-tag lab">Lab / Practical</span>`
                : `<span class="tt-tag theory">Lecture</span>`;

        card.innerHTML = `
            <div class="tt-item-time">
                <span class="tt-time-start">${item.start}</span>
                <span class="tt-time-divider">to</span>
                <span class="tt-time-end">${item.end}</span>
            </div>
            <div class="tt-item-content">
                <div class="tt-item-header">
                    <span class="tt-item-title">${resolved.label}</span>
                    ${typeBadge}
                </div>
                <div class="tt-item-meta">
                    ${!isBreak ? `<span><i data-lucide="user"></i> ${resolved.faculty}</span>` : ""}
                    ${!isBreak ? `<span><i data-lucide="map-pin"></i> ${resolved.roomName} (${resolved.floorLabel})</span>` : `<span><i data-lucide="coffee"></i> 1 hr Lunch Break</span>`}
                </div>
                ${item.desc ? `<p class="tt-item-desc">${item.desc}</p>` : ""}
            </div>
            <div class="tt-item-actions">
                ${!isBreak ? `
                    <button class="btn-xs btn-blue" onclick="if(typeof openPickupModal==='function'){ closeTimetableModal(); openPickupModal({ roomId: '${resolved.roomId}', roomName: '${(resolved.roomName || resolved.roomId).replace(/'/g, "\\'")}', floor: ${resolved.floor}, floorLabel: '${resolved.floorLabel}' }); } else { navigateToRoom('${resolved.roomId}', ${resolved.floor}); }" title="Navigate to this room">
                        <i data-lucide="navigation"></i> Route
                    </button>
                ` : ""}
            </div>
        `;
        listContainer.appendChild(card);
    });

    if (typeof safeCreateIcons === "function") safeCreateIcons();
}

/**
 * Creates the DOM elements for the timetable modal if not present
 */
function createTimetableModalDOM() {
    const modal = document.createElement("div");
    modal.className = "modal-overlay";
    modal.id = "timetable-modal";
    modal.style.display = "none";
    modal.onclick = (e) => {
        if (e.target === modal) closeTimetableModal();
    };

    modal.innerHTML = `
        <div class="modal-box timetable-modal-box">
            <div class="modal-header">
                <div class="tt-modal-title-group">
                    <div class="tt-modal-badge">TE AIML • 2026</div>
                    <h3>Smart Lecture Timetable</h3>
                    <p class="tt-modal-sub">Anjuman-I-Islam's Kalsekar Technical Campus | Class Teacher: Prof. Vrushali Thakur</p>
                </div>
                <button class="close-btn" onclick="closeTimetableModal()"><i data-lucide="x"></i></button>
            </div>

            <!-- Controls: Batch filter & Audio Reminder toggle -->
            <div class="tt-toolbar">
                <div class="tt-filter-group">
                    <label class="tt-label"><i data-lucide="users"></i> My Batch:</label>
                    <select id="tt-batch-select" class="select-control-sm" onchange="onBatchChange(this.value)">
                        <option value="all">All Batches</option>
                        <option value="1">Batch 1</option>
                        <option value="2">Batch 2</option>
                        <option value="3">Batch 3</option>
                    </select>
                </div>

                <div class="tt-filter-group">
                    <label class="tt-label"><i data-lucide="book-open"></i> MDM Elective:</label>
                    <select id="tt-mdm-select" class="select-control-sm" onchange="onMDMChange(this.value)">
                        <option value="all">All Groups</option>
                        <option value="ECS">ECS (Electronics & Computer Science)</option>
                        <option value="ECE">ECE (Electronics & Communication)</option>
                        <option value="CE">CE (Civil Engineering)</option>
                        <option value="ME">ME (Mechanical Engineering)</option>
                    </select>
                </div>

                <div class="tt-filter-group tt-toggle-group">
                    <label class="toggle-label">
                        <input type="checkbox" id="tt-audio-toggle" onchange="toggleAudioReminder(this.checked)" />
                        <span class="toggle-track"><span class="toggle-thumb"></span></span>
                        <span><i data-lucide="volume-2"></i> Chime Alert</span>
                    </label>
                </div>
            </div>

            <!-- Day Selector Tabs -->
            <div class="tt-day-tabs">
                <button class="tt-day-tab" data-day="1" onclick="renderTimetableDayView(1)">Monday</button>
                <button class="tt-day-tab" data-day="2" onclick="renderTimetableDayView(2)">Tuesday</button>
                <button class="tt-day-tab" data-day="3" onclick="renderTimetableDayView(3)">Wednesday</button>
                <button class="tt-day-tab" data-day="4" onclick="renderTimetableDayView(4)">Thursday</button>
                <button class="tt-day-tab" data-day="5" onclick="renderTimetableDayView(5)">Friday</button>
                <button class="tt-day-tab" data-day="6" onclick="renderTimetableDayView(6)">Saturday</button>
            </div>

            <!-- Lecture Cards Container -->
            <div class="tt-lecture-list" id="tt-lecture-list"></div>

            <!-- Test Simulator Bar: For instant demo/evaluation of any day & time! -->
            <div class="tt-simulator-bar">
                <div class="sim-header">
                    <span class="sim-title"><i data-lucide="flask-conical"></i> Demo Time-Travel Simulator</span>
                    <button class="btn-xs btn-ghost" id="sim-reset-btn" onclick="resetSimulator()" style="display:none;">
                        <i data-lucide="rotate-ccw"></i> Use Real Time
                    </button>
                </div>
                <p class="sim-desc">Test how the lecture reminder behaves at different days &amp; times:</p>
                <div class="sim-presets">
                    <button class="btn-xs sim-chip" onclick="simulateTime(2, '11:20')">Tue 11:20 AM (RL @ B-202)</button>
                    <button class="btn-xs sim-chip" onclick="simulateTime(3, '08:30')">Wed 08:30 AM (Labs)</button>
                    <button class="btn-xs sim-chip" onclick="simulateTime(2, '12:30')">Lunch (12:30 PM)</button>
                    <button class="btn-xs sim-chip" onclick="simulateTime(5, '11:20')">Fri 11:20 AM (DL @ B-206A)</button>
                    <button class="btn-xs sim-chip" onclick="simulateTime(4, '09:05')">Thu 09:05 AM (Upcoming)</button>
                </div>
            </div>
        </div>
    `;

    document.body.appendChild(modal);

    // Hydrate controls
    const batchSelect = document.getElementById("tt-batch-select");
    if (batchSelect) batchSelect.value = userBatch;

    const mdmSelect = document.getElementById("tt-mdm-select");
    if (mdmSelect) mdmSelect.value = userMDM;

    const audioToggle = document.getElementById("tt-audio-toggle");
    if (audioToggle) audioToggle.checked = reminderAudioEnabled;
}

// User Batch Selection Handler
function onBatchChange(val) {
    userBatch = val;
    localStorage.setItem("user_tt_batch", val);
    updateLectureReminderWidget();
    const activeTab = document.querySelector(".tt-day-tab.active");
    if (activeTab) {
        renderTimetableDayView(parseInt(activeTab.getAttribute("data-day"), 10));
    }
}

// User MDM Group Selection Handler
function onMDMChange(val) {
    userMDM = val;
    localStorage.setItem("user_tt_mdm", val);
    updateLectureReminderWidget();
    const activeTab = document.querySelector(".tt-day-tab.active");
    if (activeTab) {
        renderTimetableDayView(parseInt(activeTab.getAttribute("data-day"), 10));
    }
}

// Audio Chime Toggle Handler
function toggleAudioReminder(checked) {
    reminderAudioEnabled = checked;
    localStorage.setItem("user_tt_audio", checked ? "true" : "false");
    if (checked) {
        playReminderChime();
        if (typeof showToast === "function") showToast("🔔 Lecture chime alert enabled!");
    }
}

/**
 * Simulator function: sets fake date/time for demonstration
 */
function simulateTime(dayOfWeek, timeHHMM) {
    const [h, m] = timeHHMM.split(":").map(Number);
    const d = new Date();
    // Adjust day of week
    const currentDay = d.getDay();
    const diffDays = dayOfWeek - currentDay;
    d.setDate(d.getDate() + diffDays);
    d.setHours(h, m, 0, 0);

    simulatedDate = d;

    const resetBtn = document.getElementById("sim-reset-btn");
    if (resetBtn) resetBtn.style.display = "inline-flex";

    updateLectureReminderWidget();
    renderTimetableDayView(dayOfWeek);

    if (typeof showToast === "function") {
        showToast(`⏱️ Simulated: ${d.toLocaleDateString('en-US', { weekday: 'short' })} ${formatMinutes(h * 60 + m)}`);
    }
}

function resetSimulator() {
    simulatedDate = null;
    const resetBtn = document.getElementById("sim-reset-btn");
    if (resetBtn) resetBtn.style.display = "none";

    updateLectureReminderWidget();
    const eff = getEffectiveDateTime();
    renderTimetableDayView(eff.getDay() === 0 ? 1 : eff.getDay());

    if (typeof showToast === "function") {
        showToast("⏱️ Returned to live real-time clock");
    }
}

// Initialize on page load or immediately if document is already ready
function initTimetableFeature() {
    updateLectureReminderWidget();
    setInterval(updateLectureReminderWidget, 30000);
}

if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initTimetableFeature);
} else {
    initTimetableFeature();
}
