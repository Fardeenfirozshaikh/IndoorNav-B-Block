/**
 * auth.js
 * Student Authentication, Splash Screen & Real-World Student Dashboard
 * B-Block IndoorNav & Campus Companion
 * 
 * Features:
 * 1. App Beginning: Real-world cinematic animated splash screen with dynamic status & skip option.
 * 2. Phase 2: Dedicated Student Registration & Sign-In Phase with batch, branch, MDM, roll number, avatar.
 * 3. Phase 3: Comprehensive Student Dashboard with ID Pass, Live Next Lecture card, 1-click Classroom Routing,
 *    Today's Schedule timeline, Quick Campus Launchpad & Persistent Navigation.
 */

const AUTH_STORAGE_KEY = "indoornav_student_profile";

const BRANCH_MAP = {
    "AIML": "AI & Machine Learning (AIML)",
    "COMP": "Computer Engineering",
    "ECS": "Electronics & Computer Science",
    "CIVIL": "Civil Engineering",
    "MECH": "Mechanical Engineering"
};

const YEAR_MAP = {
    "FE": "First Year (FE)",
    "SE": "Second Year (SE)",
    "TE": "Third Year (TE)",
    "BE": "Final Year (BE)"
};

let currentActiveAppTab = "route";
let selectedStudentAvatarEmoji = "🤖";
let splashProgressInterval = null;
let splashAutoDismissTimeout = null;

// =============================================================
// --- 1. LOCAL STORAGE & PROFILE MANAGEMENT ---
// =============================================================

/**
 * Gets currently logged in student profile from localStorage
 */
function getStudentProfile() {
    try {
        const raw = localStorage.getItem(AUTH_STORAGE_KEY);
        if (!raw) return null;
        return JSON.parse(raw);
    } catch (e) {
        console.error("Error reading student profile:", e);
        return null;
    }
}

/**
 * Saves student profile and synchronizes with timetable preferences
 */
function saveStudentProfile(profile) {
    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(profile));
    
    // Automatically synchronize timetable settings with student batch & MDM
    if (profile.batch) {
        localStorage.setItem("user_tt_batch", profile.batch);
        if (typeof userBatch !== "undefined") {
            userBatch = profile.batch;
        }
    }
    if (profile.mdm) {
        localStorage.setItem("user_tt_mdm", profile.mdm);
        if (typeof userMDM !== "undefined") {
            userMDM = profile.mdm;
        }
    }

    // Refresh timetable widgets if available
    if (typeof updateLectureReminderWidget === "function") {
        updateLectureReminderWidget();
    }
    const activeTab = document.querySelector(".tt-day-tab.active");
    if (activeTab && typeof renderTimetableDayView === "function") {
        renderTimetableDayView(parseInt(activeTab.getAttribute("data-day"), 10));
    }

    updateHeaderStudentUI();
    if (document.getElementById("student-dashboard") && document.getElementById("student-dashboard").style.display !== "none") {
        renderStudentDashboard();
    }
}

/**
 * Updates top sidebar header with student's profile information
 */
function updateHeaderStudentUI() {
    const profile = getStudentProfile();
    const nameEl = document.getElementById("header-student-name");
    const subEl = document.getElementById("header-student-sub");
    const loginBtn = document.getElementById("student-login-btn");
    const brandIcon = document.getElementById("brand-logo-container");

    if (profile && profile.name) {
        if (nameEl) nameEl.textContent = profile.name;
        if (subEl) {
            subEl.innerHTML = `<span class="student-badge-pill">${profile.branch} • Batch ${profile.batch}</span>`;
        }
        if (loginBtn) {
            loginBtn.title = `Logged in: ${profile.name} (${profile.rollNo})`;
            loginBtn.classList.add("active");
            loginBtn.innerHTML = `<i data-lucide="user-check"></i>`;
        }
        if (brandIcon) {
            brandIcon.title = `Student ID: ${profile.rollNo} (Click to open Dashboard)`;
        }
    } else {
        if (nameEl) nameEl.textContent = "IndoorNav";
        if (subEl) subEl.textContent = "B Block — Engineering";
        if (loginBtn) {
            loginBtn.title = "Student Login";
            loginBtn.classList.remove("active");
            loginBtn.innerHTML = `<i data-lucide="user"></i>`;
        }
    }

    if (typeof safeCreateIcons === "function") safeCreateIcons();
    else if (typeof lucide !== "undefined" && lucide.createIcons) lucide.createIcons();
}

// =============================================================
// --- 2. APP SPLASH / INTRO SCREEN ANIMATION ---
// =============================================================

/**
 * Runs animated app launch sequence with progress bar & dynamic status
 */
function initSplashScreenSequence() {
    const splash = document.getElementById("app-splash-screen");
    const fill = document.getElementById("splash-progress-fill");
    const msg = document.getElementById("splash-status-msg");
    if (!splash) return;

    let progress = 10;
    const stages = [
        { at: 20, text: "Initializing multi-floor spatial engine..." },
        { at: 50, text: "Loading B-Block 4 floors & 60+ classrooms..." },
        { at: 80, text: "Synchronizing TE AIML lectures & rooms..." },
        { at: 100, text: "Ready! Welcome to AIKTC Campus." }
    ];

    if (fill) fill.style.width = "10%";

    splashProgressInterval = setInterval(() => {
        progress += 12;
        if (progress > 100) progress = 100;
        if (fill) fill.style.width = progress + "%";

        for (let i = stages.length - 1; i >= 0; i--) {
            if (progress >= stages[i].at) {
                if (msg) msg.textContent = stages[i].text;
                break;
            }
        }

        if (progress >= 100) {
            clearInterval(splashProgressInterval);
            splashProgressInterval = null;
            splashAutoDismissTimeout = setTimeout(() => {
                dismissSplashScreen();
            }, 450);
        }
    }, 180);
}

/**
 * Dismisses splash screen with smooth exit animation & enters Auth or Dashboard
 */
function dismissSplashScreen() {
    if (splashProgressInterval) {
        clearInterval(splashProgressInterval);
        splashProgressInterval = null;
    }
    if (splashAutoDismissTimeout) {
        clearTimeout(splashAutoDismissTimeout);
        splashAutoDismissTimeout = null;
    }

    const splash = document.getElementById("app-splash-screen");
    if (splash) {
        splash.classList.add("dismissed");
        setTimeout(() => {
            splash.style.display = "none";
        }, 520);
    }

    const profile = getStudentProfile();
    const isGuest = sessionStorage.getItem("indoornav_guest_mode") === "true";

    if (profile) {
        // Registered student: open Route Planner / Navigation screen directly!
        openRoutePlanner();
        if (typeof showToast === "function") {
            showToast(`👋 Welcome back, ${profile.name.split(" ")[0]}!`);
        }
    } else if (isGuest) {
        // Guest mode: open Route Planner / Navigation screen
        openRoutePlanner();
    } else {
        // First run: Open dedicated Student Registration Screen!
        openAuthScreen("register");
    }
}

// =============================================================
// --- 3. STUDENT REGISTRATION & LOGIN PHASE (PHASE 2) ---
// =============================================================

/**
 * Opens dedicated Auth Screen
 */
function openAuthScreen(mode = "register") {
    const authScreen = document.getElementById("auth-screen");
    const dashView = document.getElementById("student-dashboard");
    const appShell = document.getElementById("app-shell");

    if (dashView) dashView.style.display = "none";
    if (appShell) appShell.style.display = "none";
    if (authScreen) authScreen.style.display = "flex";

    switchAuthTab(mode);
    if (typeof safeCreateIcons === "function") safeCreateIcons();
}

/**
 * Closes Auth Screen
 */
function closeAuthScreen() {
    const authScreen = document.getElementById("auth-screen");
    if (authScreen) authScreen.style.display = "none";
}

/**
 * Switches between Register and Sign-In tabs
 */
function switchAuthTab(tab) {
    const regTabBtn = document.getElementById("auth-tab-reg");
    const logTabBtn = document.getElementById("auth-tab-log");
    const regView = document.getElementById("auth-view-register");
    const logView = document.getElementById("auth-view-login");

    if (tab === "login") {
        if (regTabBtn) regTabBtn.classList.remove("active");
        if (logTabBtn) logTabBtn.classList.add("active");
        if (regView) regView.classList.remove("active");
        if (logView) logView.classList.add("active");
        const rollInput = document.getElementById("login-roll-input");
        if (rollInput) rollInput.focus();
    } else {
        if (regTabBtn) regTabBtn.classList.add("active");
        if (logTabBtn) logTabBtn.classList.remove("active");
        if (regView) regView.classList.add("active");
        if (logView) logView.classList.remove("active");
        const nameInput = document.getElementById("reg-name");
        if (nameInput) nameInput.focus();
    }

    if (typeof safeCreateIcons === "function") safeCreateIcons();
}

/**
 * Selects student avatar in registration form
 */
function selectStudentAvatar(emoji) {
    selectedStudentAvatarEmoji = emoji;
    document.querySelectorAll(".avatar-chip").forEach(chip => {
        if (chip.getAttribute("data-avatar") === emoji) {
            chip.classList.add("active");
        } else {
            chip.classList.remove("active");
        }
    });
}

/**
 * Toggles PIN visibility
 */
function togglePinVisibility() {
    const pinInput = document.getElementById("login-pin-input");
    const eyeIcon = document.getElementById("pin-eye-icon");
    if (!pinInput) return;

    if (pinInput.type === "password") {
        pinInput.type = "text";
        if (eyeIcon) eyeIcon.setAttribute("data-lucide", "eye-off");
    } else {
        pinInput.type = "password";
        if (eyeIcon) eyeIcon.setAttribute("data-lucide", "eye");
    }
    if (typeof safeCreateIcons === "function") safeCreateIcons();
}

/**
 * Handles Student Registration Form Submission
 */
function handleRegisterSubmit(event) {
    if (event && event.preventDefault) event.preventDefault();

    const name = document.getElementById("reg-name").value.trim();
    const rollNo = document.getElementById("reg-roll").value.trim().toUpperCase();
    const year = document.getElementById("reg-year").value;
    const branch = document.getElementById("reg-branch").value;
    const batch = document.getElementById("reg-batch").value;
    const mdm = document.getElementById("reg-mdm").value;

    if (!name) {
        if (typeof showToast === "function") showToast("⚠️ Please enter your full student name");
        document.getElementById("reg-name").focus();
        return false;
    }

    if (!rollNo) {
        if (typeof showToast === "function") showToast("⚠️ Please enter your roll number / PRN");
        document.getElementById("reg-roll").focus();
        return false;
    }

    const profile = {
        name,
        rollNo,
        year,
        yearName: YEAR_MAP[year] || year,
        branch,
        branchName: BRANCH_MAP[branch] || branch,
        batch,
        mdm,
        avatar: selectedStudentAvatarEmoji || "🤖",
        institution: "AIKTC School of Engineering",
        loginTime: Date.now()
    };

    saveStudentProfile(profile);
    closeAuthScreen();
    openRoutePlanner();

    if (typeof showToast === "function") {
        showToast(`🎉 Registration successful! Welcome to Campus, ${name}!`);
    }

    return false;
}

/**
 * Handles Student Login Form Submission
 */
function handleLoginSubmit(event) {
    if (event && event.preventDefault) event.preventDefault();

    const rollNo = document.getElementById("login-roll-input").value.trim().toUpperCase();
    if (!rollNo) {
        if (typeof showToast === "function") showToast("⚠️ Please enter your Roll Number / PRN");
        document.getElementById("login-roll-input").focus();
        return false;
    }

    let profile = getStudentProfile();
    if (profile && profile.rollNo === rollNo) {
        profile.loginTime = Date.now();
        saveStudentProfile(profile);
    } else {
        // If not found or logging with different roll no, initialize clean profile
        profile = {
            name: "Fardeen Khan",
            rollNo: rollNo,
            year: "TE",
            yearName: "Third Year (TE)",
            branch: "AIML",
            branchName: "AI & Machine Learning (AIML)",
            batch: "B1",
            mdm: "MDM1",
            avatar: selectedStudentAvatarEmoji || "🤖",
            institution: "AIKTC School of Engineering",
            loginTime: Date.now()
        };
        saveStudentProfile(profile);
    }

    closeAuthScreen();
    openRoutePlanner();

    if (typeof showToast === "function") {
        showToast(`👋 Logged in successfully: ${profile.name} (${profile.rollNo})`);
    }

    return false;
}

/**
 * 1-Click Auto-Fill Demo Student for instant evaluation
 */
function quickFillDemoAndRegister() {
    const demoProfile = {
        name: "Fardeen Khan",
        rollNo: "22AIML042",
        year: "TE",
        yearName: "Third Year (TE)",
        branch: "AIML",
        branchName: "AI & Machine Learning (AIML)",
        batch: "B1",
        mdm: "MDM1",
        avatar: "🤖",
        institution: "AIKTC School of Engineering",
        loginTime: Date.now()
    };

    saveStudentProfile(demoProfile);
    closeAuthScreen();
    openRoutePlanner();

    if (typeof showToast === "function") {
        showToast("✨ Signed in with sample student: Fardeen Khan (TE AIML • B1)!");
    }
}

/**
 * Continue browsing as Guest / Campus Visitor
 */
function continueAsGuestVisitor() {
    sessionStorage.setItem("indoornav_guest_mode", "true");
    closeAuthScreen();
    openRoutePlanner();

    if (typeof showToast === "function") {
        showToast("Browsing campus as Visitor / Guest");
    }
}

// =============================================================
// --- 4. STUDENT DASHBOARD SCREEN (PHASE 3 HUB) ---
// =============================================================

/**
 * Opens Student Dashboard View
 */
function openStudentDashboard() {
    currentActiveAppTab = "dashboard";

    const authScreen = document.getElementById("auth-screen");
    const dashView = document.getElementById("student-dashboard");
    const appShell = document.getElementById("app-shell");

    if (authScreen) authScreen.style.display = "none";
    if (appShell) appShell.style.display = "none";
    if (dashView) dashView.style.display = "flex";

    updateBottomNavState("dashboard");
    renderStudentDashboard();
    updateHeaderStudentUI();

    if (typeof safeCreateIcons === "function") safeCreateIcons();
}

/**
 * Renders & updates all dynamic data in the Student Dashboard
 */
function renderStudentDashboard() {
    const profile = getStudentProfile() || {
        name: "Guest Student",
        rollNo: "GUEST-01",
        branch: "AIML",
        branchName: "Artificial Intelligence & Data Science",
        year: "TE",
        yearName: "Third Year",
        batch: "B1",
        mdm: "MDM1",
        avatar: "🎓"
    };

    // 1. Greeting & Topbar
    const hour = new Date().getHours();
    let greetingPrefix = "Good evening,";
    if (hour < 12) greetingPrefix = "Good morning,";
    else if (hour < 17) greetingPrefix = "Good afternoon,";

    const greetingTimeEl = document.getElementById("dash-greeting-time");
    const firstNameEl = document.getElementById("dash-student-firstname");
    const avatarBadge = document.getElementById("dash-avatar-badge");

    if (greetingTimeEl) greetingTimeEl.textContent = greetingPrefix;
    if (firstNameEl) firstNameEl.textContent = profile.name.split(" ")[0];
    if (avatarBadge) avatarBadge.textContent = profile.avatar || "🤖";

    // 2. ID Hero Pass Card
    const idFullname = document.getElementById("dash-id-fullname");
    const idRoll = document.getElementById("dash-id-roll");
    const idYear = document.getElementById("dash-id-year");
    const idBranch = document.getElementById("dash-id-branch");
    const idAvatar = document.getElementById("dash-id-avatar");

    if (idFullname) idFullname.textContent = profile.name;
    if (idRoll) idRoll.textContent = profile.rollNo;
    if (idYear) idYear.textContent = `${profile.year} • Semester 6`;
    if (idBranch) idBranch.textContent = profile.branchName || BRANCH_MAP[profile.branch] || profile.branch;

    if (idAvatar) {
        if (profile.avatar && profile.avatar !== "🤖") {
            idAvatar.textContent = profile.avatar;
        } else {
            const parts = profile.name.trim().split(" ");
            const initials = parts.length > 1 ? (parts[0][0] + parts[parts.length - 1][0]) : parts[0].slice(0, 2);
            idAvatar.textContent = initials.toUpperCase();
        }
    }

    // Synchronize batch chips in Hero
    ["B1", "B2", "B3"].forEach(b => {
        const chip = document.getElementById(`dash-chip-${b}`);
        if (chip) {
            if (profile.batch === b) chip.classList.add("active");
            else chip.classList.remove("active");
        }
    });

    // 3. Connect with Live Lecture card in timetable.js
    renderDashboardLiveLectureCard(profile);

    // 4. Render Today's Schedule timeline
    renderDashboardScheduleTimeline(profile);

    if (typeof safeCreateIcons === "function") safeCreateIcons();
}

/**
 * Updates Live Next Lecture Hero Card using timetable engine
 */
function renderDashboardLiveLectureCard(profile) {
    const badgeText = document.getElementById("dash-lr-badge-text");
    const badgeBox = document.getElementById("dash-lr-status-badge");
    const titleEl = document.getElementById("dash-lr-title");
    const timeEl = document.getElementById("dash-lr-time");
    const facultyEl = document.getElementById("dash-lr-faculty");
    const roomEl = document.getElementById("dash-lr-room");
    const countdownEl = document.getElementById("dash-lr-countdown");
    const navBtn = document.getElementById("dash-lr-nav-btn");

    if (typeof getNextLecture !== "function") {
        if (titleEl) titleEl.textContent = "DE LAB-B402 (CSE AIML)";
        if (roomEl) roomEl.textContent = "3rd Floor • Room B-402";
        return;
    }

    const now = typeof getEffectiveDateTime === "function" ? getEffectiveDateTime() : new Date();
    const data = getNextLecture(now);

    const current = data.currentLecture;
    const next = data.nextLecture;
    const currentMins = data.currentMins;

    if (current && current.type !== "break") {
        const resolved = resolveRoomForLecture(current);
        const minsLeft = current.endMins - currentMins;

        if (badgeBox) badgeBox.className = "dash-lr-badge happening";
        if (badgeText) badgeText.textContent = "LIVE NOW";
        if (titleEl) titleEl.textContent = resolved.label;
        if (timeEl) timeEl.textContent = `${formatMinutes(current.startMins)} - ${formatMinutes(current.endMins)}`;
        if (facultyEl) facultyEl.textContent = `Faculty: ${resolved.faculty}`;
        if (roomEl) roomEl.textContent = `${resolved.roomName} (${resolved.floorLabel})`;
        if (countdownEl) countdownEl.textContent = `${minsLeft} mins left in class`;

        if (navBtn) {
            navBtn.style.display = "flex";
            navBtn.onclick = () => {
                currentPendingDestination = resolved;
                openPickupModal(resolved);
            };
        }
    } else if (next) {
        const resolved = resolveRoomForLecture(next);
        const minsUntil = next.startMins - currentMins;

        if (badgeBox) {
            badgeBox.className = minsUntil <= 15 ? "dash-lr-badge urgent" : "dash-lr-badge upcoming";
        }
        if (badgeText) {
            badgeText.textContent = minsUntil <= 15 ? "UPCOMING SOON" : "NEXT LECTURE";
        }
        if (titleEl) titleEl.textContent = resolved.label;
        if (timeEl) timeEl.textContent = `${formatMinutes(next.startMins)} - ${formatMinutes(next.endMins)}`;
        if (facultyEl) facultyEl.textContent = `Faculty: ${resolved.faculty}`;
        if (roomEl) roomEl.textContent = `${resolved.roomName} (${resolved.floorLabel})`;
        if (countdownEl) {
            countdownEl.textContent = minsUntil > 60
                ? `Starts in ${Math.floor(minsUntil / 60)}h ${minsUntil % 60}m`
                : `Starts in ${minsUntil} mins`;
        }

        if (navBtn) {
            navBtn.style.display = "flex";
            navBtn.onclick = () => {
                currentPendingDestination = resolved;
                openPickupModal(resolved);
            };
        }
    } else if (current && current.type === "break") {
        if (badgeBox) badgeBox.className = "dash-lr-badge break";
        if (badgeText) badgeText.textContent = "LUNCH BREAK";
        if (titleEl) titleEl.textContent = "Lunch & Recess";
        if (timeEl) timeEl.textContent = "12:15 PM - 1:15 PM";
        if (facultyEl) facultyEl.textContent = "AIKTC B-Block Canteen & Foyer";
        if (roomEl) roomEl.textContent = "Ground Floor Entrance";
        if (countdownEl) countdownEl.textContent = "Classes resume at 1:15 PM";
        if (navBtn) {
            navBtn.style.display = "flex";
            navBtn.onclick = () => navigateFromDashboardToCurrentClass();
        }
    } else {
        if (badgeBox) badgeBox.className = "dash-lr-badge done";
        if (badgeText) badgeText.textContent = "DAY COMPLETE";
        if (titleEl) titleEl.textContent = "No More Lectures Today";
        if (timeEl) timeEl.textContent = "Free Period";
        if (facultyEl) facultyEl.textContent = "Self Study / Library";
        if (roomEl) roomEl.textContent = "B-Block Reading Hall";
        if (countdownEl) countdownEl.textContent = "All classes done";
        if (navBtn) {
            navBtn.style.display = "flex";
            navBtn.onclick = () => navigateFromDashboardToCurrentClass();
        }
    }
}

/**
 * Renders Today's Schedule timeline in Dashboard
 */
function renderDashboardScheduleTimeline(profile) {
    const listContainer = document.getElementById("dash-schedule-list");
    const dayLabel = document.getElementById("dash-schedule-day-label");
    if (!listContainer) return;

    listContainer.innerHTML = "";

    const effDate = typeof getEffectiveDateTime === "function" ? getEffectiveDateTime() : new Date();
    const dayOfWeek = effDate.getDay();
    const dayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    if (dayLabel) dayLabel.textContent = dayNames[dayOfWeek];

    if (typeof TIMETABLE_SCHEDULE === "undefined" || !TIMETABLE_SCHEDULE[dayOfWeek] || TIMETABLE_SCHEDULE[dayOfWeek].length === 0) {
        listContainer.innerHTML = `
            <div style="padding: 18px; text-align: center; color: var(--text-muted); font-size: 13px; background: var(--bg-card); border-radius: var(--radius-sm); border: 1px dashed var(--border-color);">
                🎉 No classes scheduled for today (${dayNames[dayOfWeek]})! Enjoy your weekend or self-study time.
            </div>
        `;
        return;
    }

    const schedule = TIMETABLE_SCHEDULE[dayOfWeek];
    const currentMins = effDate.getHours() * 60 + effDate.getMinutes();

    schedule.forEach(item => {
        // Filter by student batch if practical
        const studentBatchNum = parseInt((profile.batch || "B1").replace(/\D/g, ""), 10) || 1;
        if (item.type === "lab" && item.batch !== "all") {
            if (item.batches) {
                const mySub = item.batches.find(b => b.batch === studentBatchNum);
                if (!mySub) return;
            }
        }

        const resolved = resolveRoomForLecture(item);
        const isCurrent = (currentMins >= item.startMins && currentMins < item.endMins);

        const row = document.createElement("div");
        row.className = `dash-schedule-item ${isCurrent ? "active-now" : ""}`;
        row.innerHTML = `
            <div class="schedule-item-left">
                <div class="schedule-item-time">
                    <span class="time-slot">${item.start}</span>
                    <span class="time-type-badge">${item.type}</span>
                </div>
                <div class="schedule-item-info">
                    <span class="schedule-item-subject">${resolved.label}</span>
                    <span class="schedule-item-meta">
                        <span><i data-lucide="user"></i> ${resolved.faculty}</span>
                        <span>•</span>
                        <span><i data-lucide="map-pin"></i> ${resolved.roomName}</span>
                    </span>
                </div>
            </div>
            ${item.type !== "break" ? `
                <button type="button" class="schedule-item-route-btn" onclick="openPickupModal({ roomId: '${resolved.roomId}', roomName: '${(resolved.roomName || resolved.roomId).replace(/'/g, "\\'")}', floor: ${resolved.floor}, floorLabel: '${resolved.floorLabel}' });" title="Route to ${resolved.roomName}">
                    <i data-lucide="navigation"></i> Route
                </button>
            ` : ""}
        `;
        listContainer.appendChild(row);
    });

    if (typeof safeCreateIcons === "function") safeCreateIcons();
}

/**
 * Switch batch directly from Dashboard hero chips
 */
function switchDashboardBatch(newBatch) {
    const profile = getStudentProfile();
    if (!profile) return;

    profile.batch = newBatch;
    saveStudentProfile(profile);

    ["B1", "B2", "B3"].forEach(b => {
        const chip = document.getElementById(`dash-chip-${b}`);
        if (chip) {
            if (b === newBatch) chip.classList.add("active");
            else chip.classList.remove("active");
        }
    });

    renderStudentDashboard();
    if (typeof showToast === "function") {
        showToast(`🔄 Switched to Batch ${newBatch}. Class schedule updated!`);
    }
}

/**
 * Currently pending destination room for routing
 */
let currentPendingDestination = {
    roomId: "B-402",
    roomName: "DE LAB-B402 (CSE AIML)",
    floor: 3,
    floorLabel: "3rd Floor"
};

/**
 * 1-Click Navigate from Dashboard to active/next class:
 * Immediately prompts user for their current pickup location, then triggers map routing.
 */
function navigateFromDashboardToCurrentClass() {
    const now = typeof getEffectiveDateTime === "function" ? getEffectiveDateTime() : new Date();
    let resolved = null;

    if (typeof getNextLecture === "function") {
        const data = getNextLecture(now);
        const targetLecture = data.currentLecture || data.nextLecture;
        if (targetLecture && typeof resolveRoomForLecture === "function") {
            resolved = resolveRoomForLecture(targetLecture);
        }
    }

    // Fallback: check DOM elements of hero card (dash-lr-room, dash-lr-title)
    if (!resolved) {
        const roomEl = document.getElementById("dash-lr-room");
        const titleEl = document.getElementById("dash-lr-title");
        const roomText = roomEl ? roomEl.textContent.trim() : "";
        const titleText = titleEl ? titleEl.textContent.trim() : "";

        if (roomText.includes("B-402") || titleText.includes("DE LAB") || titleText.includes("Deep Learning")) {
            resolved = { roomId: "B-402", roomName: "DE LAB-B402 (CSE AIML)", floor: 3, floorLabel: "3rd Floor" };
        } else if (roomText.includes("B-401") || titleText.includes("AIML")) {
            resolved = { roomId: "B-401", roomName: "AIML LAB-B401 (CSE AIML)", floor: 3, floorLabel: "3rd Floor" };
        } else if (roomText.includes("B-316")) {
            resolved = { roomId: "B-316", roomName: "Classroom B-316", floor: 2, floorLabel: "2nd Floor" };
        } else if (roomText.includes("B-408")) {
            resolved = { roomId: "B-408", roomName: "Classroom B-408", floor: 3, floorLabel: "3rd Floor" };
        } else {
            resolved = { roomId: "B-402", roomName: "DE LAB-B402 (CSE AIML)", floor: 3, floorLabel: "3rd Floor" };
        }
    }

    currentPendingDestination = resolved;

    // Immediately display pickup prompt modal
    openPickupModal(resolved);
}

/**
 * Displays the Pickup Location Prompt Modal
 */
function openPickupModal(dest) {
    const modal = document.getElementById("pickup-location-modal");
    if (!modal) return;

    if (dest) {
        currentPendingDestination = dest;
    }

    const destNameEl = document.getElementById("pickup-modal-dest-name");
    const destFloorEl = document.getElementById("pickup-modal-dest-floor");
    const pickupInput = document.getElementById("pickup-input");

    if (destNameEl) destNameEl.textContent = dest.roomName || dest.roomId;
    if (destFloorEl) {
        destFloorEl.innerHTML = `<i data-lucide="layers"></i> ${dest.floorLabel || ('Floor ' + dest.floor)} &bull; Room ${dest.roomId}`;
    }

    if (pickupInput) {
        if (typeof userPosition !== "undefined" && userPosition && userPosition.room) {
            pickupInput.value = userPosition.room;
        } else {
            pickupInput.value = "";
            pickupInput.placeholder = "e.g. Entrance Foyer, B-101, B-201, Lift...";
        }
    }

    modal.style.display = "flex";
    if (typeof safeCreateIcons === "function") safeCreateIcons();

    setTimeout(() => {
        if (pickupInput) pickupInput.focus();
    }, 100);
}

/**
 * Closes the Pickup Location Prompt Modal
 */
function closePickupModal() {
    const modal = document.getElementById("pickup-location-modal");
    if (modal) modal.style.display = "none";
}

/**
 * Select a quick starting point chip
 */
function selectPickupChip(displayName, nodeId, floor) {
    const pickupInput = document.getElementById("pickup-input");
    if (pickupInput) {
        pickupInput.value = displayName;
        pickupInput.dataset.nodeId = nodeId;
        pickupInput.dataset.floor = floor;
    }
}

/**
 * Opens QR Scanner to set Pickup location
 */
function openQRScannerForPickup() {
    closePickupModal();
    if (typeof openQRScanner === "function") openQRScanner();
    if (typeof qrPickupCallback !== "undefined") {
        qrPickupCallback = (scannedRoom) => {
            const pickupInput = document.getElementById("pickup-input");
            if (pickupInput) pickupInput.value = scannedRoom;
            openPickupModal(currentPendingDestination);
        };
    }
}

/**
 * Handles Pickup Location Form Submission:
 * Captures user input and triggers map routing directly
 */
function handlePickupSubmit(event) {
    if (event) event.preventDefault();

    const pickupInput = document.getElementById("pickup-input");
    let pickupLocation = pickupInput ? pickupInput.value.trim() : "";

    if (!pickupLocation) {
        pickupLocation = "GF-ENT"; // Default to Entrance Foyer
    }

    const stairsToggle = document.getElementById("pickup-stairs-toggle");
    const avoidStairs = stairsToggle ? stairsToggle.checked : false;

    closePickupModal();

    // Automatically trigger map routing with user's pickup location and target classroom
    if (typeof executeDirectRoute === "function") {
        executeDirectRoute(
            pickupLocation,
            currentPendingDestination.roomId || "B-402",
            currentPendingDestination.floor,
            avoidStairs
        );
    } else {
        openIndoorMap();
        if (typeof navigateToRoom === "function") {
            navigateToRoom(currentPendingDestination.roomId, currentPendingDestination.floor);
        }
    }

    return false;
}

/**
 * Quick routes to frequent destination room from Dashboard
 */
function quickRouteToRoom(roomKey, floor) {
    currentPendingDestination = { roomId: roomKey, roomName: roomKey, floor: floor };
    openPickupModal(currentPendingDestination);
}

/**
 * Opens Route Planner & Directions search screen (Sidebar view in app-shell, without showing map)
 */
function openRoutePlanner() {
    currentActiveAppTab = "route";

    const dashView = document.getElementById("student-dashboard");
    const authScreen = document.getElementById("auth-screen");
    const appShell = document.getElementById("app-shell");

    if (dashView) dashView.style.display = "none";
    if (authScreen) authScreen.style.display = "none";
    if (appShell) {
        appShell.style.display = "block";
        // Remove .show-map so that .sidebar (Route Search & Directions) is displayed
        appShell.classList.remove("show-map");
    }

    updateBottomNavState("route");
    updateHeaderStudentUI();
    if (typeof updateLectureReminderWidget === "function") {
        updateLectureReminderWidget();
    }

    const sidebar = document.getElementById("sidebar");
    if (sidebar) sidebar.scrollTop = 0;

    if (typeof safeCreateIcons === "function") safeCreateIcons();
}

/**
 * Open indoor map view from Dashboard
 */
function openIndoorMap() {
    currentActiveAppTab = "map";

    const dashView = document.getElementById("student-dashboard");
    const authScreen = document.getElementById("auth-screen");
    const appShell = document.getElementById("app-shell");

    if (dashView) dashView.style.display = "none";
    if (authScreen) authScreen.style.display = "none";
    if (appShell) {
        appShell.style.display = "block";
        // Show map screen with transition
        appShell.classList.add("show-map");
    }

    updateBottomNavState("map");

    if (typeof resizeMapSvg === "function") resizeMapSvg();
    if (typeof safeCreateIcons === "function") safeCreateIcons();
}

/**
 * Opens QR Scanner from Dashboard
 */
function openQRScannerFromDashboard() {
    openIndoorMap();
    if (typeof openQRScanner === "function") openQRScanner();
}

/**
 * Starts PDR step tracking from Dashboard
 */
function startPDRFromDashboard() {
    openIndoorMap();
    if (typeof startPDR === "function") startPDR();
}

/**
 * Switch bottom navigation active tab
 */
function switchToAppTab(tab) {
    if (tab === "dashboard") {
        openStudentDashboard();
    } else if (tab === "route") {
        openRoutePlanner();
    } else if (tab === "map") {
        openIndoorMap();
    } else if (tab === "timetable") {
        if (typeof openTimetableModal === "function") openTimetableModal();
    } else if (tab === "idcard") {
        openStudentProfileModal();
    }
}

function updateBottomNavState(activeTab) {
    ["dash", "route", "map", "tt", "id"].forEach(id => {
        const tabEl = document.getElementById(`bnav-${id}`);
        if (tabEl) {
            if ((activeTab === "dashboard" && id === "dash") ||
                (activeTab === "route" && id === "route") ||
                (activeTab === "map" && id === "map")) {
                tabEl.classList.add("active");
            } else {
                tabEl.classList.remove("active");
            }
        }
    });
}

/**
 * Global Theme Toggle
 */
function toggleThemeGlobal() {
    const html = document.documentElement;
    const currentTheme = html.getAttribute("data-theme") || "dark";
    const newTheme = currentTheme === "dark" ? "light" : "dark";
    html.setAttribute("data-theme", newTheme);
    localStorage.setItem("indoornav_theme", newTheme);

    const themeIcons = [document.getElementById("theme-icon")];
    themeIcons.forEach(icon => {
        if (icon) icon.setAttribute("data-lucide", newTheme === "dark" ? "sun" : "moon");
    });

    if (typeof safeCreateIcons === "function") safeCreateIcons();
    if (typeof showToast === "function") showToast(`Switched to ${newTheme} mode`);
}

// =============================================================
// --- 5. DIGITAL STUDENT ID CARD & MODAL SYSTEM ---
// =============================================================

/**
 * Opens Digital Student ID Card & Profile Modal
 */
function openStudentProfileModal() {
    const profile = getStudentProfile();
    if (!profile) {
        openAuthScreen("register");
        return;
    }

    const modal = document.getElementById("student-profile-modal");
    if (!modal) return;

    // Populate ID card fields
    const nameEl = document.getElementById("id-card-name");
    const rollEl = document.getElementById("id-card-roll");
    const branchEl = document.getElementById("id-card-branch");
    const yearEl = document.getElementById("id-card-year");
    const batchEl = document.getElementById("id-card-batch");
    const initialsEl = document.getElementById("id-card-initials");

    if (nameEl) nameEl.textContent = profile.name;
    if (rollEl) rollEl.textContent = profile.rollNo;
    if (branchEl) branchEl.textContent = profile.branchName || profile.branch;
    if (yearEl) yearEl.textContent = `${profile.year} • Semester 6`;
    if (batchEl) batchEl.textContent = `Batch ${profile.batch} (MDM: ${profile.mdm})`;

    if (initialsEl) {
        if (profile.avatar && profile.avatar !== "🤖") {
            initialsEl.textContent = profile.avatar;
        } else {
            const parts = profile.name.trim().split(" ");
            const initials = parts.length > 1 ? (parts[0][0] + parts[parts.length - 1][0]) : parts[0].slice(0, 2);
            initialsEl.textContent = initials.toUpperCase();
        }
    }

    // Highlight active batch chip in modal
    document.querySelectorAll(".id-batch-chip").forEach(chip => {
        const chipBatch = chip.getAttribute("data-batch");
        if (chipBatch === profile.batch) {
            chip.classList.add("active");
        } else {
            chip.classList.remove("active");
        }
    });

    // Generate Student Pass QR Code
    const qrContainer = document.getElementById("id-card-qr");
    if (qrContainer) {
        qrContainer.innerHTML = "";
        const qrPayload = `AIKTC-STUDENT:${profile.rollNo}:${profile.name}:${profile.branch}:${profile.batch}`;
        if (typeof QRCode !== "undefined") {
            try {
                new QRCode(qrContainer, {
                    text: qrPayload,
                    width: 90,
                    height: 90,
                    colorDark: "#0f172a",
                    colorLight: "#ffffff",
                    correctLevel: QRCode.CorrectLevel.M
                });
            } catch (e) {
                qrContainer.innerHTML = `<span style="font-size:10px;color:#94a3b8;">${profile.rollNo}</span>`;
            }
        }
    }

    modal.style.display = "flex";
    if (typeof safeCreateIcons === "function") safeCreateIcons();
}

/**
 * Closes Digital Student ID Card Modal
 */
function closeStudentProfileModal() {
    const modal = document.getElementById("student-profile-modal");
    if (modal) modal.style.display = "none";
}

/**
 * Switches batch directly from the profile modal
 */
function switchStudentBatch(newBatch) {
    const profile = getStudentProfile();
    if (!profile) return;

    profile.batch = newBatch;
    saveStudentProfile(profile);

    document.querySelectorAll(".id-batch-chip").forEach(chip => {
        if (chip.getAttribute("data-batch") === newBatch) {
            chip.classList.add("active");
        } else {
            chip.classList.remove("active");
        }
    });

    const batchEl = document.getElementById("id-card-batch");
    if (batchEl) batchEl.textContent = `Batch ${profile.batch} (MDM: ${profile.mdm})`;

    if (typeof showToast === "function") {
        showToast(`🔄 Switched to Batch ${newBatch}. Timetable updated!`);
    }
}

/**
 * Logs out the student, removes profile, and returns to Register phase
 */
function logoutStudent() {
    localStorage.removeItem(AUTH_STORAGE_KEY);
    closeStudentProfileModal();
    updateHeaderStudentUI();

    // Reset timetable to default B1
    localStorage.setItem("user_tt_batch", "B1");
    if (typeof userBatch !== "undefined") userBatch = "B1";
    if (typeof updateLectureReminderWidget === "function") updateLectureReminderWidget();

    // Hide dashboard and show Auth Screen
    const dashView = document.getElementById("student-dashboard");
    if (dashView) dashView.style.display = "none";

    openAuthScreen("login");

    if (typeof showToast === "function") {
        showToast("👋 Logged out of student account");
    }
}

/**
 * Opens Legacy Login Modal if called by old buttons
 */
function openStudentLoginModal(isEditMode = false) {
    openAuthScreen(isEditMode ? "register" : "login");
}

function closeStudentLoginModal() {
    closeAuthScreen();
}

function handleStudentLoginSubmit(event) {
    return handleRegisterSubmit(event);
}

function quickAutoFillDemoStudent() {
    quickFillDemoAndRegister();
}

function continueAsGuest() {
    continueAsGuestVisitor();
}

// =============================================================
// --- 6. AUTO BOOTSTRAP ON APPLICATION LOAD ---
// =============================================================

function bootstrapApplication() {
    // 1. Initialize theme
    const savedTheme = localStorage.getItem("indoornav_theme");
    if (savedTheme) {
        document.documentElement.setAttribute("data-theme", savedTheme);
    }

    // 2. Hydrate Header UI
    updateHeaderStudentUI();

    // 3. Start real-world splash sequence
    initSplashScreenSequence();
}

// Auto-run when DOM is ready
if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bootstrapApplication);
} else {
    bootstrapApplication();
}
