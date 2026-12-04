/**
 * IndoorNav: Smart Indoor Navigation System
 * Dynamic JSON-Driven Navigation Platform
 */

// --- 1. DYNAMIC DATA MODELS ---
let ROOMS = [];
let NODES = {};
let EDGES = [];
let FLOOR_LABELS = {};
let buildingLayout = null;

// Safe icon hydration helper in case CDN fails to load
function safeCreateIcons() {
    if (typeof lucide !== 'undefined' && lucide.createIcons) {
        try {
            lucide.createIcons();
        } catch (e) {
            console.warn("Lucide icons hydration failed", e);
        }
    }
}

// Fetch layout from URL helper (with XHR fallback for file:/// protocol in WebView)
function fetchLayout(url) {
    const cleanUrl = url.split("?")[0];
    const sep = url.includes("?") ? "&" : "?";
    const cacheBustedUrl = window.location.protocol === 'file:' ? cleanUrl : (url + sep + "v=" + Date.now());

    fetch(cacheBustedUrl)
        .then(res => {
            if (!res.ok) throw new Error("Network response not ok");
            return res.json();
        })
        .then(data => {
            loadLayout(data);
        })
        .catch(err => {
            console.warn("fetch() failed, trying XMLHttpRequest for local file/offline asset:", err);
            try {
                const xhr = new XMLHttpRequest();
                xhr.open("GET", cleanUrl, true);
                if (xhr.overrideMimeType) {
                    xhr.overrideMimeType("application/json");
                }
                xhr.onload = function() {
                    if (xhr.status === 200 || (xhr.status === 0 && xhr.responseText)) {
                        try {
                            const data = JSON.parse(xhr.responseText);
                            loadLayout(data);
                        } catch (parseErr) {
                            console.error("Error parsing layout JSON:", parseErr);
                            showToast("Failed to parse layout");
                        }
                    } else {
                        console.error("XHR failed with status:", xhr.status);
                        showToast("Failed to load preset layout");
                    }
                };
                xhr.onerror = function(e) {
                    console.error("XHR onerror:", e);
                    showToast("Failed to load preset layout");
                };
                xhr.send();
            } catch (xhrErr) {
                console.error("Error executing XMLHttpRequest:", xhrErr);
                showToast("Failed to load preset layout");
            }
        });
}

// Load dynamic layout JSON config
function loadLayout(data) {
    // 1. Stop any active navigation/simulations
    stopSimulation();
    closeDetailCard();
    resetNav();

    // 2. Load basic details
    buildingLayout = data;
    ROOMS = data.rooms;

    // Update brand titles dynamically
    const brandTitle = document.querySelector(".brand-title");
    if (brandTitle) brandTitle.textContent = data.buildingName || "IndoorNav";
    document.title = `${data.buildingName || "IndoorNav"} - Smart Indoor Navigation`;

    // 3. Populate floor labels lookup
    FLOOR_LABELS = {};
    data.floors.forEach(f => {
        FLOOR_LABELS[f.id] = f.name;
    });

    // 4. Dynamically build floor switcher buttons (populate ALL containers)
    const allSwitchers = document.querySelectorAll(".floor-switcher");
    allSwitchers.forEach(floorSwitcher => {
        floorSwitcher.innerHTML = "";
        data.floors.forEach((floor, idx) => {
            const btn = document.createElement("button");
            btn.className = `floor-btn ${idx === 0 ? "active" : ""}`;
            btn.setAttribute("data-floor", floor.id);
            // Get short text representation (e.g. Ground, 1st, 2nd)
            btn.textContent = floor.name.split(" ")[0];
            
            btn.addEventListener("click", () => {
                document.querySelectorAll(".floor-btn").forEach(b => b.classList.remove("active"));
                document.querySelectorAll(`.floor-btn[data-floor="${floor.id}"]`).forEach(b => b.classList.add("active"));
                renderFloorMap(floor.id);
                closeDetailCard();
            });
            floorSwitcher.appendChild(btn);
        });
    });

    // Update SVG viewBox to match building dimensions
    const mapSvg = document.getElementById("campus-map-svg");
    if (mapSvg && data.dimensions) {
        mapSvg.setAttribute("viewBox", `0 0 ${data.dimensions.width} ${data.dimensions.height}`);
    }

    // 5. Update dynamic category labels for the browse section
    const classroomBtn = document.getElementById("filter-btn-classroom");
    const labBtn = document.getElementById("filter-btn-lab");
    if (data.buildingName.toLowerCase().includes("mall")) {
        if (classroomBtn) classroomBtn.innerHTML = `<i data-lucide="shopping-bag"></i> Shops`;
        if (labBtn) labBtn.innerHTML = `<i data-lucide="utensils"></i> Food`;
    } else if (data.buildingName.toLowerCase().includes("hospital")) {
        if (classroomBtn) classroomBtn.innerHTML = `<i data-lucide="activity"></i> Clinics`;
        if (labBtn) labBtn.innerHTML = `<i data-lucide="test-tube-2"></i> Labs`;
    } else {
        if (classroomBtn) classroomBtn.innerHTML = `<i data-lucide="book-open"></i> Class/Shop`;
        if (labBtn) labBtn.innerHTML = `<i data-lucide="flask-conical"></i> Lab/Clinic`;
    }

    // 6. Rebuild pathfinding graph and UI dropdown lists
    buildGraph();
    populateSearchDropdowns();

    // 7. Render first floor map
    const defaultFloorId = data.floors[0].id;
    renderFloorMap(defaultFloorId);
    
    // 8. Re-hydrate UI icons
    safeCreateIcons();
    showToast(`Loaded: ${data.buildingName}`);
}

// Generate the graph connections dynamically from building layout config
function buildGraph() {
    if (!buildingLayout) return;

    // Reset nodes and edges
    Object.keys(NODES).forEach(key => delete NODES[key]);
    EDGES.length = 0;

    const layout = buildingLayout;

    // 1. Generate Corridor & Connector Nodes on each floor
    layout.floors.forEach(floor => {
        const floorPrefix = floor.id + "_";

        // Corridor intersections
        layout.corridors.forEach(c => {
            addGraphNode(floorPrefix + c.id, c.x, c.y, floor.id, c.name, "corridor");
        });

        // Vertical Connectors (Stairs & Elevators)
        layout.verticalConnectors.forEach(vc => {
            addGraphNode(floorPrefix + vc.id, vc.x, vc.y, floor.id, vc.name, vc.type);
        });

        // Add corridor edges (hallway networks)
        layout.corridorEdges.forEach(edge => {
            addGraphEdge(floorPrefix + edge.u, floorPrefix + edge.v, edge.weight, "corridor");
        });
    });

    // 2. Generate Main Entrance (Floor 0 only)
    if (layout.entranceNode) {
        const ent = layout.entranceNode;
        const entranceId = ent.floor + "_" + ent.id;
        addGraphNode(entranceId, ent.x, ent.y, ent.floor, ent.name, ent.type);
        addGraphEdge(ent.floor + "_" + ent.connectTo, entranceId, ent.weight, "corridor");
    }

    // 3. Connect Vertical Transport across adjacent floors
    for (let f = 0; f < layout.floors.length - 1; f++) {
        const currentPrefix = f + "_";
        const nextPrefix = (f + 1) + "_";

        layout.verticalConnectors.forEach(vc => {
            const weight = vc.type === "elevator" ? 120 : 180; // 120px weight elevator, 180px stairs
            addGraphEdge(currentPrefix + vc.id, nextPrefix + vc.id, weight, vc.type);
        });
    }

    // 4. Connect Individual Rooms to nearest corridor node
    ROOMS.forEach(room => {
        const floorPrefix = room.floor + "_";
        const door = room.door;
        const targetCorridorNode = floorPrefix + door.targetNode;

        // Add the Room Door node to the graph
        const doorNodeId = floorPrefix + "door_" + room.id.toLowerCase();
        addGraphNode(doorNodeId, door.x, door.y, room.floor, `${room.name} Doorway`, "door");

        // Connect Room Center to Door Node
        const centerNodeId = room.id;
        addGraphNode(centerNodeId, room.x + room.w / 2, room.y + room.h / 2, room.floor, room.name, room.type);
        addGraphEdge(centerNodeId, doorNodeId, Math.max(room.w, room.h) / 2, "corridor");

        // Connect Door Node to nearest Corridor Node
        if (NODES[targetCorridorNode]) {
            const dx = Math.abs(door.x - NODES[targetCorridorNode].x);
            const dy = Math.abs(door.y - NODES[targetCorridorNode].y);
            const distance = Math.sqrt(dx * dx + dy * dy);
            addGraphEdge(doorNodeId, targetCorridorNode, distance, "corridor");
        } else {
            console.warn(`buildGraph: Target corridor node ${targetCorridorNode} not found for room ${room.id}`);
        }
    });
}

function addGraphNode(id, x, y, floor, name, type) {
    NODES[id] = { id, x, y, floor, name, type };
}

function addGraphEdge(u, v, weight, type) {
    EDGES.push({ u, v, weight, type });
}


// --- 2. DIJKSTRA PATHFINDING ENGINE ---

function findShortestPath(startNodeId, endNodeId, avoidStairs = false) {
    if (!NODES[startNodeId] || !NODES[endNodeId]) {
        console.error("Dijkstra: Invalid start or end node ID", startNodeId, endNodeId);
        return null;
    }

    const distances = {};
    const previous = {};
    const queue = [];

    // Initialize distances
    Object.keys(NODES).forEach(nodeId => {
        distances[nodeId] = Infinity;
        previous[nodeId] = null;
    });

    distances[startNodeId] = 0;
    queue.push({ id: startNodeId, dist: 0 });

    while (queue.length > 0) {
        // Sort queue by shortest distance
        queue.sort((a, b) => a.dist - b.dist);
        const current = queue.shift();
        const currentId = current.id;

        if (currentId === endNodeId) break; // Destination reached

        if (current.dist > distances[currentId]) continue;

        // Get neighbors
        const neighbors = getNeighbors(currentId, avoidStairs);
        neighbors.forEach(neighbor => {
            const alt = distances[currentId] + neighbor.weight;
            if (alt < distances[neighbor.id]) {
                distances[neighbor.id] = alt;
                previous[neighbor.id] = currentId;
                queue.push({ id: neighbor.id, dist: alt });
            }
        });
    }

    // Reconstruct path
    const path = [];
    let currentId = endNodeId;
    if (distances[endNodeId] === Infinity) return null; // Unreachable

    while (currentId !== null) {
        path.unshift(NODES[currentId]);
        currentId = previous[currentId];
    }

    return {
        path,
        distance: distances[endNodeId],
        time: calculateEstimatedTime(path)
    };
}

function getNeighbors(nodeId, avoidStairs) {
    const neighbors = [];
    EDGES.forEach(edge => {
        let target = null;
        if (edge.u === nodeId) {
            target = edge.v;
        } else if (edge.v === nodeId) {
            target = edge.u;
        }

        if (target) {
            // Apply accessibility filter
            if (avoidStairs && edge.type === "stairs") {
                return;
            }
            neighbors.push({ id: target, weight: edge.weight, type: edge.type });
        }
    });
    return neighbors;
}

function calculateEstimatedTime(path) {
    let distanceInPixels = 0;
    let elevatorTransitions = 0;
    let stairsTransitions = 0;

    for (let i = 0; i < path.length - 1; i++) {
        const curr = path[i];
        const next = path[i + 1];

        if (curr.floor !== next.floor) {
            const edge = EDGES.find(e => 
                (e.u === curr.id && e.v === next.id) || (e.v === curr.id && e.u === next.id)
            );
            if (edge && edge.type === "elevator") {
                elevatorTransitions++;
            } else {
                stairsTransitions++;
            }
        } else {
            const dx = curr.x - next.x;
            const dy = curr.y - next.y;
            distanceInPixels += Math.sqrt(dx*dx + dy*dy);
        }
    }

    // Convert pixel distance to meters (10 pixels = 1 meter)
    const distanceMeters = distanceInPixels / 10;
    
    // Average walking speed: 1.2 m/s
    let walkTimeSeconds = distanceMeters / 1.2;

    // Add time penalties for floor transitions
    walkTimeSeconds += elevatorTransitions * 15; // 15s wait/ride per floor
    walkTimeSeconds += stairsTransitions * 30; // 30s climb per floor

    return {
        seconds: Math.round(walkTimeSeconds),
        meters: Math.round(distanceMeters)
    };
}


// --- 3. DIRECTION GENERATION ENGINE ---

function generateStepByStepDirections(path) {
    if (!path || path.length < 2) return [];

    const directions = [];
    let accumulatedDist = 0;

    // Start node details
    directions.push({
        type: "start",
        text: `Depart from ${path[0].name}`,
        distance: 0,
        icon: "play-circle"
    });

    for (let i = 1; i < path.length; i++) {
        const prev = path[i - 1];
        const curr = path[i];
        const next = path[i + 1];

        // 1. Floor Change Event
        if (prev.floor !== curr.floor) {
            const isElevator = prev.id.includes("ELEVATOR") && curr.id.includes("ELEVATOR");
            const directionStr = curr.floor > prev.floor ? "up" : "down";
            directions.push({
                type: isElevator ? "elevator" : "stairs",
                text: `Take the ${isElevator ? "Elevator" : "Stairs"} ${directionStr} to ${FLOOR_LABELS[curr.floor]}`,
                distance: 0,
                icon: isElevator ? "arrow-up-down" : "trending-up"
            });
            accumulatedDist = 0;
            continue;
        }

        // Calculate distance
        const segmentDist = Math.round(Math.sqrt((curr.x - prev.x)**2 + (curr.y - prev.y)**2) / 10);
        accumulatedDist += segmentDist;

        // 2. Turning directions based on heading change vector calculations
        if (next && next.floor === curr.floor) {
            const vector1 = { x: curr.x - prev.x, y: curr.y - prev.y };
            const vector2 = { x: next.x - curr.x, y: next.y - curr.y };
            
            const angle1 = Math.atan2(vector1.y, vector1.x);
            const angle2 = Math.atan2(vector2.y, vector2.x);
            let diff = angle2 - angle1;
            
            while (diff < -Math.PI) diff += 2 * Math.PI;
            while (diff > Math.PI) diff -= 2 * Math.PI;

            const turnThreshold = 0.5; // ~30 deg

            if (curr.type === "corridor" && Math.abs(diff) > turnThreshold) {
                const turnDirection = diff > 0 ? "right" : "left";
                directions.push({
                    type: turnDirection,
                    text: `Turn ${turnDirection === "right" ? "Right" : "Left"} onto corridor`,
                    distance: accumulatedDist,
                    icon: turnDirection === "right" ? "corner-up-right" : "corner-up-left"
                });
                accumulatedDist = 0;
            }
        }

        // 3. Reached destination room doorway
        if (curr.type === "door" && i === path.length - 2) {
            directions.push({
                type: "arrival",
                text: `Arrive at the entrance of ${path[path.length - 1].name}`,
                distance: accumulatedDist,
                icon: "map-pin"
            });
        }
    }

    directions.push({
        type: "finish",
        text: `You have arrived at ${path[path.length - 1].name}!`,
        distance: 0,
        icon: "check-circle"
    });

    const cleanDirections = [];
    directions.forEach((step, idx) => {
        if (idx === 0 || idx === directions.length - 1 || step.type === "elevator" || step.type === "stairs" || step.type === "arrival") {
            cleanDirections.push(step);
        } else if (step.distance > 0) {
            cleanDirections.push(step);
        }
    });

    return cleanDirections;
}


// --- 4. MAP RENDERING ENGINE ---
let currentFloor = 0;
let activePathData = null;
let zoomScale = 1.0;
let panX = 0;
let panY = 0;
let isPanning = false;
let startPanX, startPanY;

// UI State
let startNodeId = "";
let endNodeId = "";
let selectedRoomId = "";

// Walking Simulator
let simulatorInterval = null;
let simT = 0;
let simSegmentIndex = 0;
let isSimulating = false;
const SIM_SPEED = 0.05;

// Draw floor plan elements dynamically
function renderFloorMap(floor) {
    if (!buildingLayout) return;
    currentFloor = floor;
    
    // Update active floor tab buttons
    document.querySelectorAll(".floor-btn").forEach(btn => {
        btn.classList.toggle("active", parseInt(btn.dataset.floor) === floor);
    });

    const container = document.getElementById("map-transform-group");
    container.innerHTML = "";

    // --- Explicit Background Fill (SVG doesn't inherit CSS background) ---
    const bgRect = document.createElementNS("http://www.w3.org/2000/svg", "rect");
    bgRect.setAttribute("x", 0);
    bgRect.setAttribute("y", 0);
    bgRect.setAttribute("width",  buildingLayout.dimensions ? buildingLayout.dimensions.width  : 1000);
    bgRect.setAttribute("height", buildingLayout.dimensions ? buildingLayout.dimensions.height : 600);
    bgRect.setAttribute("class", "map-bg-rect");
    container.appendChild(bgRect);

    // --- Floor Plan Background Image ---
    const floorData = buildingLayout.floors.find(f => f.id === floor);
    if (floorData && floorData.imageFile) {
        const img = document.createElementNS("http://www.w3.org/2000/svg", "image");
        img.setAttribute("x", 0);
        img.setAttribute("y", 0);
        img.setAttribute("width", buildingLayout.dimensions.width);
        img.setAttribute("height", buildingLayout.dimensions.height);
        img.setAttribute("preserveAspectRatio", "xMidYMid meet");
        img.setAttribute("href", floorData.imageFile);
        img.setAttribute("opacity", "0.92");
        container.appendChild(img);
    }

    // Draw grid canvas lines
    for (let x = 50; x < 800; x += 50) {
        const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
        line.setAttribute("x1", x); line.setAttribute("y1", 0);
        line.setAttribute("x2", x); line.setAttribute("y2", 500);
        line.setAttribute("class", "map-grid");
        container.appendChild(line);
    }
    for (let y = 50; y < 500; y += 50) {
        const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
        line.setAttribute("x1", 0); line.setAttribute("y1", y);
        line.setAttribute("x2", 800); line.setAttribute("y2", y);
        line.setAttribute("class", "map-grid");
        container.appendChild(line);
    }

    // Outer framing wall
    const outerWall = document.createElementNS("http://www.w3.org/2000/svg", "rect");
    outerWall.setAttribute("x", 10); outerWall.setAttribute("y", 10);
    outerWall.setAttribute("width", 780); outerWall.setAttribute("height", 480);
    outerWall.setAttribute("fill", "none");
    outerWall.setAttribute("stroke", "var(--border-color)");
    outerWall.setAttribute("stroke-width", "3");
    outerWall.setAttribute("rx", "12");
    container.appendChild(outerWall);

    // Draw hallway walks (thick strokes)
    buildingLayout.corridorEdges.forEach(edge => {
        const uNode = NODES[floor + "_" + edge.u];
        const vNode = NODES[floor + "_" + edge.v];
        if (uNode && vNode) {
            const hall = document.createElementNS("http://www.w3.org/2000/svg", "line");
            hall.setAttribute("x1", uNode.x); hall.setAttribute("y1", uNode.y);
            hall.setAttribute("x2", vNode.x); hall.setAttribute("y2", vNode.y);
            hall.setAttribute("stroke", "var(--bg-card)");
            hall.setAttribute("stroke-width", "16");
            hall.setAttribute("stroke-linecap", "round");
            hall.setAttribute("opacity", "0.4");
            container.appendChild(hall);
        }
    });

    // Draw dotted corridor guide lines
    buildingLayout.corridorEdges.forEach(edge => {
        const uNode = NODES[floor + "_" + edge.u];
        const vNode = NODES[floor + "_" + edge.v];
        if (uNode && vNode) {
            const guide = document.createElementNS("http://www.w3.org/2000/svg", "line");
            guide.setAttribute("x1", uNode.x); guide.setAttribute("y1", uNode.y);
            guide.setAttribute("x2", vNode.x); guide.setAttribute("y2", vNode.y);
            guide.setAttribute("class", "map-corridor-line");
            container.appendChild(guide);
        }
    });

    // Main entrance node connection layout
    if (floor === 0 && buildingLayout.entranceNode) {
        const ent = buildingLayout.entranceNode;
        const connNode = NODES[floor + "_" + ent.connectTo];
        if (connNode) {
            const hall = document.createElementNS("http://www.w3.org/2000/svg", "line");
            hall.setAttribute("x1", ent.x); hall.setAttribute("y1", ent.y);
            hall.setAttribute("x2", connNode.x); hall.setAttribute("y2", connNode.y);
            hall.setAttribute("stroke", "var(--bg-card)");
            hall.setAttribute("stroke-width", "16");
            hall.setAttribute("stroke-linecap", "round");
            hall.setAttribute("opacity", "0.4");
            container.appendChild(hall);

            const guide = document.createElementNS("http://www.w3.org/2000/svg", "line");
            guide.setAttribute("x1", ent.x); guide.setAttribute("y1", ent.y);
            guide.setAttribute("x2", connNode.x); guide.setAttribute("y2", connNode.y);
            guide.setAttribute("class", "map-corridor-line");
            container.appendChild(guide);
        }
    }

    // Draw Stairs/Elevators vertical connectors
    drawStairsAndElevators(floor, container);

    // Draw Rooms (skip if floor image is shown — draw translucent overlays only when no image)
    const _hasImage = floorData && floorData.imageFile;
    ROOMS.filter(r => r.floor === floor).forEach(room => {
        const rect = document.createElementNS("http://www.w3.org/2000/svg", "rect");
        rect.setAttribute("x", room.x);
        rect.setAttribute("y", room.y);
        rect.setAttribute("width", room.w);
        rect.setAttribute("height", room.h);
        rect.setAttribute("rx", "8");
        rect.setAttribute("id", `svg-room-${room.id}`);
        rect.setAttribute("class", "map-room");
        
        rect.style.fill = _hasImage ? `var(--room-${room.type})` : `var(--room-${room.type})`;
        rect.style.stroke = `var(--room-${room.type}-stroke)`;
        rect.style.strokeWidth = "1.5px";
        // Increase transparency when image is behind rooms so floor plan is visible
        rect.style.opacity = _hasImage ? "0.72" : "1";

        rect.addEventListener("click", (e) => {
            e.stopPropagation();
            selectRoom(room.id);
        });
        container.appendChild(rect);

        // Room title with dynamic word wrapping for narrow rooms
        const text = document.createElementNS("http://www.w3.org/2000/svg", "text");
        text.setAttribute("x", room.x + room.w / 2);
        text.setAttribute("class", "room-label");

        // Split name into words and wrap them to fit the room's width nicely
        const words = room.name.split(" ");
        const lines = [];
        let currentLine = "";
        const maxCharsPerLine = Math.max(8, Math.floor(room.w / 6.5)); // estimate character width as ~6.5px at 11px font size

        words.forEach(word => {
            // Group parenthetical room IDs on their own line if possible
            if (word.startsWith("(") && word.endsWith(")")) {
                if (currentLine) {
                    lines.push(currentLine);
                    currentLine = "";
                }
                lines.push(word);
                return;
            }

            if ((currentLine + " " + word).trim().length > maxCharsPerLine) {
                if (currentLine) lines.push(currentLine);
                currentLine = word;
            } else {
                currentLine = (currentLine + " " + word).trim();
            }
        });
        if (currentLine) lines.push(currentLine);

        // Center the vertical stack of lines
        const lineCount = lines.length;
        const lineSpacing = 12; // vertical separation between lines
        const baseY = room.y + room.h / 2 - (lineCount - 1) * (lineSpacing / 2) - 1.5;
        text.setAttribute("y", baseY);

        lines.forEach((line, idx) => {
            const tspan = document.createElementNS("http://www.w3.org/2000/svg", "tspan");
            tspan.setAttribute("x", room.x + room.w / 2);
            if (idx > 0) {
                tspan.setAttribute("dy", lineSpacing);
            }
            tspan.textContent = line;
            text.appendChild(tspan);
        });
        container.appendChild(text);

        // Room details label (drawn only for spacious rooms to avoid overlap clutter)
        if (room.w >= 65 && room.h >= 65 && lineCount <= 3) {
            const descText = document.createElementNS("http://www.w3.org/2000/svg", "text");
            descText.setAttribute("x", room.x + room.w / 2);
            descText.setAttribute("y", baseY + (lineCount - 1) * lineSpacing + 12);
            descText.setAttribute("class", "room-desc-label");
            
            let labelContent = "";
            if (room.contact) {
                labelContent = room.contact.split(" (")[0];
            } else {
                labelContent = room.type.charAt(0).toUpperCase() + room.type.slice(1);
            }

            descText.textContent = labelContent;
            container.appendChild(descText);
        }
    });

    // Draw doors
    drawRoomDoors(floor, container);

    // If route path exists, plot it
    if (activePathData && !isSimulating) {
        drawPathGraphic(container);
    }

    // Re-attach the live user dot after SVG re-render (innerHTML reset clears it)
    ensureUserDot();
}

function drawStairsAndElevators(floor, container) {
    if (!buildingLayout) return;

    const floorPrefix = floor + "_";
    
    buildingLayout.verticalConnectors.forEach(vc => {
        const id = floorPrefix + vc.id;
        const x = vc.x - 15;
        const y = vc.y - 15;
        const short = vc.type === "elevator" ? "EL" : "ST";
        const strokeColor = vc.type === "elevator" ? "#3b82f6" : "#f59e0b";
        const fillColor = vc.type === "elevator" ? "#1e293b" : "#2d2a1b";

        const box = document.createElementNS("http://www.w3.org/2000/svg", "rect");
        box.setAttribute("x", x); box.setAttribute("y", y);
        box.setAttribute("width", 30); box.setAttribute("height", 30);
        box.setAttribute("rx", "6");
        box.setAttribute("fill", fillColor);
        box.setAttribute("stroke", strokeColor);
        box.setAttribute("stroke-width", "1.5");
        box.setAttribute("class", "map-room");
        box.addEventListener("click", (ev) => {
            ev.stopPropagation();
            showNodeDetails(id, vc.type);
        });
        container.appendChild(box);

        const lbl = document.createElementNS("http://www.w3.org/2000/svg", "text");
        lbl.setAttribute("x", vc.x); lbl.setAttribute("y", vc.y + 3);
        lbl.setAttribute("class", "room-label");
        lbl.setAttribute("font-size", "10px");
        lbl.textContent = short;
        container.appendChild(lbl);
    });
}

function drawRoomDoors(floor, container) {
    const floorPrefix = floor + "_";
    ROOMS.filter(r => r.floor === floor).forEach(room => {
        const doorNodeId = floorPrefix + "door_" + room.id.toLowerCase();
        const doorNode = NODES[doorNodeId];
        if (!doorNode) return;

        const doorMarker = document.createElementNS("http://www.w3.org/2000/svg", "circle");
        doorMarker.setAttribute("cx", doorNode.x);
        doorMarker.setAttribute("cy", doorNode.y);
        doorMarker.setAttribute("r", "2.5");
        doorMarker.setAttribute("fill", "#ef4444");
        doorMarker.setAttribute("opacity", "0.7");
        container.appendChild(doorMarker);
    });
}

function drawPathGraphic(container) {
    if (!activePathData) return;

    const pathNodes = activePathData.path;
    let pathD = "";
    let isDrawing = false;

    for (let i = 0; i < pathNodes.length; i++) {
        const node = pathNodes[i];
        if (node.floor === currentFloor) {
            if (!isDrawing) {
                pathD += `M ${node.x} ${node.y} `;
                isDrawing = true;
            } else {
                pathD += `L ${node.x} ${node.y} `;
            }
        } else {
            isDrawing = false;
        }
    }

    if (pathD.trim() !== "") {
        const pathLine = document.createElementNS("http://www.w3.org/2000/svg", "path");
        pathLine.setAttribute("d", pathD);
        pathLine.setAttribute("class", "route-path");
        container.appendChild(pathLine);
    }

    // Start marker
    const firstNode = pathNodes[0];
    if (firstNode.floor === currentFloor) {
        const startCircle = document.createElementNS("http://www.w3.org/2000/svg", "circle");
        startCircle.setAttribute("cx", firstNode.x);
        startCircle.setAttribute("cy", firstNode.y);
        startCircle.setAttribute("r", "6");
        startCircle.setAttribute("class", "marker-start");
        container.appendChild(startCircle);
    }

    // End marker
    const lastNode = pathNodes[pathNodes.length - 1];
    if (lastNode.floor === currentFloor) {
        const endCircle = document.createElementNS("http://www.w3.org/2000/svg", "circle");
        endCircle.setAttribute("cx", lastNode.x);
        endCircle.setAttribute("cy", lastNode.y);
        endCircle.setAttribute("r", "6");
        endCircle.setAttribute("class", "marker-end");
        container.appendChild(endCircle);
    }

    // Highlighting elevator/stairs transition exit nodes
    for (let i = 0; i < pathNodes.length - 1; i++) {
        const curr = pathNodes[i];
        const next = pathNodes[i+1];
        if (curr.floor === currentFloor && next.floor !== currentFloor) {
            const exitMarker = document.createElementNS("http://www.w3.org/2000/svg", "circle");
            exitMarker.setAttribute("cx", curr.x);
            exitMarker.setAttribute("cy", curr.y);
            exitMarker.setAttribute("r", "9");
            exitMarker.setAttribute("fill", "none");
            exitMarker.setAttribute("stroke", "var(--warning)");
            exitMarker.setAttribute("stroke-width", "2");
            exitMarker.setAttribute("stroke-dasharray", "3 3");
            container.appendChild(exitMarker);
        }
    }
}


// --- 5. INTERACTIVE SELECTIONS & DETAILS ---

function selectRoom(roomId) {
    selectedRoomId = roomId;
    
    document.querySelectorAll(".map-room").forEach(el => {
        el.classList.remove("selected");
    });

    const activeSvgRoom = document.getElementById(`svg-room-${roomId}`);
    if (activeSvgRoom) {
        activeSvgRoom.classList.add("selected");
    }

    const roomObj = ROOMS.find(r => r.id === roomId);
    if (roomObj) {
        const detailCard = document.getElementById("room-detail-card");
        const typeBadge = document.getElementById("detail-type-badge");
        
        typeBadge.className = `detail-type ${roomObj.type}`;
        typeBadge.textContent = roomObj.type;
        
        document.getElementById("detail-room-name").textContent = roomObj.name;
        // Support both 'desc' (old schema) and auto-generate from type (new schema)
        const descText = roomObj.desc ||
            (roomObj.type ? roomObj.type.charAt(0).toUpperCase() + roomObj.type.slice(1) + ` — ${FLOOR_LABELS[roomObj.floor] || 'Floor ' + roomObj.floor}` : 'Room');
        document.getElementById("detail-room-desc").textContent = descText;
        
        // Accessible badge
        const accessibleStr = roomObj.accessible === false
            ? '⚠️ Not Wheelchair Accessible'
            : '♿ Wheelchair Accessible';

        let labelIcon = "user";
        if (roomObj.type === "lab" || roomObj.type === "office") labelIcon = "user";
        else if (roomObj.type === "amenity") labelIcon = "clock";
        else labelIcon = "calendar";
        
        const contactText = roomObj.contact || accessibleStr;
        document.getElementById("detail-occupant-row").innerHTML = `
            <i data-lucide="${roomObj.accessible === false ? 'alert-triangle' : labelIcon}"></i>
            <span>${contactText}</span>
        `;
        // Support both 'hours' and 'timings' field names
        const hoursText = roomObj.hours || roomObj.timings || 'N/A';
        document.getElementById("detail-hours-row").innerHTML = `
            <i data-lucide="clock"></i>
            <span>Hours: ${hoursText}</span>
        `;
        
        detailCard.style.display = "flex";
        safeCreateIcons();
    }
}

function closeDetailCard() {
    document.getElementById("room-detail-card").style.display = "none";
    document.querySelectorAll(".map-room").forEach(el => {
        el.classList.remove("selected");
    });
}

function showNodeDetails(nodeId, type) {
    const node = NODES[nodeId];
    if (!node || !buildingLayout) return;

    const detailCard = document.getElementById("room-detail-card");
    const typeBadge = document.getElementById("detail-type-badge");
    
    typeBadge.className = `detail-type stairs`;
    typeBadge.textContent = type;
    
    document.getElementById("detail-room-name").textContent = node.name;
    const floorsStr = buildingLayout.floors.map(f => f.name).join(", ");
    document.getElementById("detail-room-desc").textContent = `Vertical connector link. Connects ${floorsStr}. Use to change floors.`;
    
    document.getElementById("detail-occupant-row").innerHTML = `
        <i data-lucide="layers"></i>
        <span>Accessibility: ${type === "elevator" ? "Wheelchair Accessible" : "Stairs / Non-Accessible"}</span>
    `;
    document.getElementById("detail-hours-row").innerHTML = `
        <i data-lucide="info"></i>
        <span>Double-click to navigate here.</span>
    `;
    
    detailCard.style.display = "flex";
    safeCreateIcons();
}

function setAsStart() {
    if (!selectedRoomId) return;
    const room = ROOMS.find(r => r.id === selectedRoomId);
    if (room) {
        document.getElementById("start-input").value = room.name;
        startNodeId = room.id;
        closeDetailCard();
        expandSheet('mid');
        showToast(`Set ${room.name} as Starting point.`);
    }
}

function setAsEnd() {
    if (!selectedRoomId) return;
    const room = ROOMS.find(r => r.id === selectedRoomId);
    if (room) {
        document.getElementById("end-input").value = room.name;
        endNodeId = room.id;
        closeDetailCard();
        expandSheet('mid');
        showToast(`Set ${room.name} as Destination.`);
    }
}


// --- 6. AUTOCOMPLETE SEARCH ---

function populateSearchDropdowns() {
    const startInput = document.getElementById("start-input");
    const endInput = document.getElementById("end-input");
    const startSuggestions = document.getElementById("start-suggestions");
    const endSuggestions = document.getElementById("end-suggestions");

    // Dynamic search options based on entrance and rooms list
    const searchOptions = [];
    if (buildingLayout && buildingLayout.entranceNode) {
        const ent = buildingLayout.entranceNode;
        searchOptions.push({
            id: ent.floor + "_" + ent.id,
            name: ent.name,
            floor: ent.floor,
            type: "entrance"
        });
    }
    searchOptions.push(...ROOMS);

    function filterSuggestions(inputVal, box) {
        box.innerHTML = "";
        if (!inputVal.trim()) {
            box.style.display = "none";
            return;
        }

        const filtered = searchOptions.filter(o => 
            o.name.toLowerCase().includes(inputVal.toLowerCase())
        );

        if (filtered.length === 0) {
            box.style.display = "none";
            return;
        }

        filtered.forEach(option => {
            const item = document.createElement("div");
            item.className = "suggestion-item";
            
            let iconName = "map-pin";
            if (option.type === "classroom" || option.type === "shop") iconName = "book-open";
            else if (option.type === "lab") iconName = "flask-conical";
            else if (option.type === "office") iconName = "briefcase";
            else if (option.type === "entrance") iconName = "home";
            else if (option.type === "amenity") iconName = "compass";

            item.innerHTML = `
                <i data-lucide="${iconName}"></i>
                <span>${option.name}</span>
                <span class="floor-tag">${FLOOR_LABELS[option.floor]}</span>
            `;
            
            item.addEventListener("click", () => {
                const inputElement = box.parentNode.querySelector("input");
                inputElement.value = option.name;
                if (inputElement.id === "start-input") {
                    startNodeId = option.id;
                } else {
                    endNodeId = option.id;
                }
                box.style.display = "none";
            });
            
            box.appendChild(item);
        });

        box.style.display = "block";
        safeCreateIcons();
    }

    // Re-bind listeners by replacing the inputs elements
    const newStartInput = startInput.cloneNode(true);
    const newEndInput = endInput.cloneNode(true);
    startInput.parentNode.replaceChild(newStartInput, startInput);
    endInput.parentNode.replaceChild(newEndInput, endInput);

    newStartInput.addEventListener("input", (e) => filterSuggestions(e.target.value, startSuggestions));
    newEndInput.addEventListener("input", (e) => filterSuggestions(e.target.value, endSuggestions));

    document.addEventListener("click", (e) => {
        if (!newStartInput.contains(e.target) && !startSuggestions.contains(e.target)) {
            startSuggestions.style.display = "none";
        }
        if (!newEndInput.contains(e.target) && !endSuggestions.contains(e.target)) {
            endSuggestions.style.display = "none";
        }
    });
}

function filterCategory(category, element) {
    document.querySelectorAll(".filter-btn").forEach(btn => btn.classList.remove("active"));
    
    if (element) {
        element.classList.add("active");
    }

    ROOMS.forEach(room => {
        const svgRoom = document.getElementById(`svg-room-${room.id}`);
        if (svgRoom) {
            if (category === "all" || room.type === category) {
                svgRoom.style.opacity = "1";
            } else {
                svgRoom.style.opacity = "0.2";
            }
        }
    });

    showToast(`Filtering: ${category.toUpperCase()}`);
}


// --- 7. ROUTE CONTROLLER & SIMULATOR ---

/**
 * Robust Room / Node resolution from queries, codes, names, or aliases
 */
function findRoomOrNode(query) {
    if (!query) return null;
    const q = query.trim().toLowerCase();

    // 1. Direct key match in NODES
    if (NODES[query]) return { id: query, name: NODES[query].name, floor: NODES[query].floor };
    if (NODES[query.toUpperCase()]) return { id: query.toUpperCase(), name: NODES[query.toUpperCase()].name, floor: NODES[query.toUpperCase()].floor };

    // 2. Entrance Aliases
    if (q.includes("entrance") || q.includes("foyer") || q === "gf-ent" || q === "gf_ent") {
        if (buildingLayout && buildingLayout.entranceNode) {
            const ent = buildingLayout.entranceNode;
            return { id: ent.floor + "_" + ent.id, name: ent.name, floor: ent.floor };
        }
        if (NODES["0_GF_ENT"]) return { id: "0_GF_ENT", name: "Entrance Foyer", floor: 0 };
    }

    // 3. Exact match Room ID in ROOMS
    let rMatch = ROOMS.find(r => r.id && r.id.toLowerCase() === q);
    if (rMatch) return { id: rMatch.id, name: rMatch.name, floor: rMatch.floor };

    // 4. Exact match Room Name in ROOMS
    rMatch = ROOMS.find(r => r.name && r.name.toLowerCase() === q);
    if (rMatch) return { id: rMatch.id, name: rMatch.name, floor: rMatch.floor };

    // 5. Check timetable ROOM_MAP if available
    if (typeof ROOM_MAP !== "undefined") {
        for (const [key, val] of Object.entries(ROOM_MAP)) {
            if (key.toLowerCase() === q || (val.name && val.name.toLowerCase() === q) || (val.id && val.id.toLowerCase() === q)) {
                return { id: val.id, name: val.name, floor: val.floor };
            }
        }
        for (const [key, val] of Object.entries(ROOM_MAP)) {
            if (key.toLowerCase().includes(q) || (val.name && val.name.toLowerCase().includes(q))) {
                return { id: val.id, name: val.name, floor: val.floor };
            }
        }
    }

    // 6. Partial match in ROOMS (id or name)
    rMatch = ROOMS.find(r => (r.id && r.id.toLowerCase().includes(q)) || (r.name && r.name.toLowerCase().includes(q)));
    if (rMatch) return { id: rMatch.id, name: rMatch.name, floor: rMatch.floor };

    // 7. Partial match in NODES
    const nodeKey = Object.keys(NODES).find(k => k.toLowerCase().includes(q) || (NODES[k].name && NODES[k].name.toLowerCase().includes(q)));
    if (nodeKey) return { id: nodeKey, name: NODES[nodeKey].name, floor: NODES[nodeKey].floor };

    return null;
}

function calculateRoute() {
    if (!startNodeId) {
        const val = document.getElementById("start-input").value;
        const match = findRoomOrNode(val);
        if (match) startNodeId = match.id;
    }
    
    if (!endNodeId) {
        const val = document.getElementById("end-input").value;
        const match = findRoomOrNode(val);
        if (match) endNodeId = match.id;
    }

    if (!startNodeId || !endNodeId) {
        showToast("Please enter a valid starting point and destination.");
        return;
    }

    const avoidStairs = document.getElementById("stairs-toggle").checked;
    
    stopSimulation();

    const result = findShortestPath(startNodeId, endNodeId, avoidStairs);
    
    if (!result) {
        showToast("No route found! (Stairs may be blocked in wheelchair accessibility mode)");
        return;
    }

    activePathData = result;

    const directionsPanel = document.getElementById("directions-panel");
    const emptyDirections = document.getElementById("empty-directions");
    
    emptyDirections.style.display = "none";
    directionsPanel.style.display = "flex";

    document.getElementById("dist-summary").textContent = `${result.time.meters}m (${formatTime(result.time.seconds)})`;

    const stepsList = document.getElementById("directions-list");
    stepsList.innerHTML = "";

    const steps = generateStepByStepDirections(result.path);
    steps.forEach(step => {
        const stepEl = document.createElement("div");
        stepEl.className = "direction-step";
        
        const distText = step.distance > 0 ? `${step.distance}m` : "";
        stepEl.innerHTML = `
            <div class="step-icon-container">
                <i data-lucide="${step.icon}"></i>
            </div>
            <div class="step-content-box">
                <span class="step-text">${step.text}</span>
                ${distText ? `<span class="step-dist">${distText}</span>` : ""}
            </div>
        `;
        stepsList.appendChild(stepEl);
    });

    safeCreateIcons();

    // Floor navigation alert banner
    const startNode = NODES[startNodeId];
    if (startNode.floor !== currentFloor) {
        const banner = document.getElementById("floor-alert-banner");
        banner.style.display = "flex";
        document.getElementById("floor-alert-text").textContent = `Route starts on ${FLOOR_LABELS[startNode.floor]}.`;
        document.getElementById("floor-alert-btn").onclick = () => {
            renderFloorMap(startNode.floor);
            banner.style.display = "none";
        };
    } else {
        document.getElementById("floor-alert-banner").style.display = "none";
    }

    renderFloorMap(currentFloor);
    showToast(`Path calculated: ${result.time.meters} meters.`);
    document.querySelector(".app-shell").classList.add("show-map");
}

/**
 * Automatically triggers map routing from pickup location to classroom destination:
 * Updates inputs, sets starting floor, renders path, and reveals the map directly.
 */
function executeDirectRoute(startQuery, destQuery, targetFloor, avoidStairs) {
    if (!buildingLayout || !NODES || Object.keys(NODES).length === 0) {
        if (typeof fetchLayout === "function") {
            fetchLayout("presets/college.json");
        }
        setTimeout(() => executeDirectRoute(startQuery, destQuery, targetFloor, avoidStairs), 250);
        return;
    }

    let sMatch = findRoomOrNode(startQuery);
    if (!sMatch) {
        sMatch = findRoomOrNode("GF-ENT") || { id: "0_GF_ENT", name: "Entrance Foyer", floor: 0 };
    }

    let dMatch = findRoomOrNode(destQuery);
    if (!dMatch) {
        dMatch = findRoomOrNode("B-402") || { id: "B-402", name: "CSE DS Lab (DE Lab)", floor: 3 };
    }

    startNodeId = sMatch.id;
    endNodeId = dMatch.id;

    const startInput = document.getElementById("start-input");
    const endInput = document.getElementById("end-input");
    if (startInput) startInput.value = sMatch.name || startQuery;
    if (endInput) endInput.value = dMatch.name || destQuery;

    const stairsToggle = document.getElementById("stairs-toggle");
    if (stairsToggle) stairsToggle.checked = !!avoidStairs;

    const startFloor = typeof sMatch.floor !== "undefined" ? sMatch.floor : 0;
    currentFloor = startFloor;
    renderFloorMap(startFloor);

    document.querySelectorAll(".floor-btn").forEach(b => {
        if (parseInt(b.getAttribute("data-floor"), 10) === startFloor) {
            b.classList.add("active");
        } else {
            b.classList.remove("active");
        }
    });

    stopSimulation();
    const result = findShortestPath(startNodeId, endNodeId, avoidStairs);

    if (result) {
        activePathData = result;

        const directionsPanel = document.getElementById("directions-panel");
        const emptyDirections = document.getElementById("empty-directions");
        if (emptyDirections) emptyDirections.style.display = "none";
        if (directionsPanel) directionsPanel.style.display = "flex";

        const distSummary = document.getElementById("dist-summary");
        if (distSummary) distSummary.textContent = `${result.time.meters}m (${formatTime(result.time.seconds)})`;

        const stepsList = document.getElementById("directions-list");
        if (stepsList) {
            stepsList.innerHTML = "";
            const steps = generateStepByStepDirections(result.path);
            steps.forEach(step => {
                const stepEl = document.createElement("div");
                stepEl.className = "direction-step";
                const distText = step.distance > 0 ? `${step.distance}m` : "";
                stepEl.innerHTML = `
                    <div class="step-icon-container">
                        <i data-lucide="${step.icon}"></i>
                    </div>
                    <div class="step-content-box">
                        <span class="step-text">${step.text}</span>
                        ${distText ? `<span class="step-dist">${distText}</span>` : ""}
                    </div>
                `;
                stepsList.appendChild(stepEl);
            });
        }

        renderFloorMap(startFloor);

        const appShell = document.getElementById("app-shell");
        if (appShell) {
            appShell.style.display = "block";
            appShell.classList.add("show-map");
        }

        showToast(`📍 Routing from ${sMatch.name || "Pickup"} to ${dMatch.name || "Classroom"} (${result.time.meters}m)`);
        safeCreateIcons();
    } else {
        showToast(`Could not calculate path between ${sMatch.name || startQuery} and ${dMatch.name || destQuery}.`);
    }
}

function startNavigation() {
    if (!activePathData) {
        showToast("Please calculate a route first.");
        return;
    }

    stopSimulation();

    isSimulating = true;
    simSegmentIndex = 0;
    simT = 0;
    
    const startNode = activePathData.path[0];
    if (currentFloor !== startNode.floor) {
        renderFloorMap(startNode.floor);
    }

    const startNavBtn = document.getElementById("start-nav-btn");
    if (startNavBtn) {
        startNavBtn.innerHTML = `<i data-lucide="square"></i> Stop Simulation`;
    }
    safeCreateIcons();

    const container = document.getElementById("map-transform-group");
    const traveler = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    traveler.setAttribute("id", "traveler-dot");
    traveler.setAttribute("class", "traveler-node");
    traveler.setAttribute("r", "7");
    traveler.setAttribute("cx", startNode.x);
    traveler.setAttribute("cy", startNode.y);
    container.appendChild(traveler);

    simulatorInterval = setInterval(simulationStep, 50);
}

function simulationStep() {
    if (!isSimulating || !activePathData) return;

    const path = activePathData.path;
    if (simSegmentIndex >= path.length - 1) {
        stopSimulation();
        showToast("You have arrived at your destination!");
        return;
    }

    const startNode = path[simSegmentIndex];
    const endNode = path[simSegmentIndex + 1];

    if (startNode.floor !== endNode.floor) {
        clearInterval(simulatorInterval);
        const action = endNode.floor > startNode.floor ? "Ascending" : "Descending";
        showToast(`Changing floors... ${action} to ${FLOOR_LABELS[endNode.floor]}`);
        
        setTimeout(() => {
            renderFloorMap(endNode.floor);
            
            const container = document.getElementById("map-transform-group");
            const traveler = document.createElementNS("http://www.w3.org/2000/svg", "circle");
            traveler.setAttribute("id", "traveler-dot");
            traveler.setAttribute("class", "traveler-node");
            traveler.setAttribute("r", "7");
            traveler.setAttribute("cx", endNode.x);
            traveler.setAttribute("cy", endNode.y);
            container.appendChild(traveler);

            simSegmentIndex++;
            simT = 0;
            
            if (isSimulating) {
                simulatorInterval = setInterval(simulationStep, 50);
            }
        }, 1500);

        return;
    }

    simT += SIM_SPEED;
    if (simT >= 1.0) {
        simSegmentIndex++;
        simT = 0;
    }

    const currentSegmentIndex = Math.min(simSegmentIndex, path.length - 1);
    const currStart = path[currentSegmentIndex];
    const currEnd = path[currentSegmentIndex + 1] || currStart;

    const x = currStart.x + (currEnd.x - currStart.x) * simT;
    const y = currStart.y + (currEnd.y - currStart.y) * simT;

    const traveler = document.getElementById("traveler-dot");
    if (traveler) {
        traveler.setAttribute("cx", x);
        traveler.setAttribute("cy", y);
    }

    updateDirectionsHighlight(currentSegmentIndex);
}

function updateDirectionsHighlight(pathIndex) {
    const steps = document.querySelectorAll(".direction-step");
    if (steps.length === 0) return;

    steps.forEach(s => s.classList.remove("active"));
    
    // Simplistic node segment mapping to navigation steps
    const index = Math.min(Math.floor(pathIndex / 2), steps.length - 1);
    if (steps[index]) {
        steps[index].classList.add("active");
    }
}

function stopSimulation() {
    isSimulating = false;
    if (simulatorInterval) {
        clearInterval(simulatorInterval);
        simulatorInterval = null;
    }
    const traveler = document.getElementById("traveler-dot");
    if (traveler) {
        traveler.remove();
    }
    const startNavBtn = document.getElementById("start-nav-btn");
    if (startNavBtn) {
        startNavBtn.innerHTML = `<i data-lucide="navigation"></i> Start Simulation`;
    }
    safeCreateIcons();
}

function resetNav() {
    stopSimulation();
    activePathData = null;
    startNodeId = "";
    endNodeId = "";
    selectedRoomId = "";

    document.getElementById("start-input").value = "";
    document.getElementById("end-input").value = "";

    document.getElementById("directions-panel").style.display = "none";
    document.getElementById("empty-directions").style.display = "flex";
    document.getElementById("floor-alert-banner").style.display = "none";
    
    renderFloorMap(currentFloor);
    showToast("Route and inputs cleared.");
    document.querySelector(".app-shell").classList.remove("show-map");
}

function swapPoints() {
    const startVal = document.getElementById("start-input").value;
    const endVal = document.getElementById("end-input").value;

    document.getElementById("start-input").value = endVal;
    document.getElementById("end-input").value = startVal;

    const tempNodeId = startNodeId;
    startNodeId = endNodeId;
    endNodeId = tempNodeId;

    if (activePathData) {
        calculateRoute();
    }
}

function formatTime(seconds) {
    if (seconds < 60) return `${seconds}s`;
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return s > 0 ? `${m}m ${s}s` : `${m}m`;
}


// --- 8. UI EVENT LISTENERS & UTILITIES ---

function setupUIEventListeners() {
    // Dynamic Preset Selection loading listener
    const layoutSelect = document.getElementById("layout-select");
    if (layoutSelect) {
        layoutSelect.addEventListener("change", (e) => {
            if (e.target.value === "local_storage") {
                const saved = localStorage.getItem("custom_indoor_layout");
                if (saved) {
                    loadLayout(JSON.parse(saved));
                }
            } else if (e.target.value) {
                fetchLayout(e.target.value);
            }
        });
    }

    // Dynamic JSON File upload listener
    const layoutUpload = document.getElementById("layout-upload");
    if (layoutUpload) {
        layoutUpload.addEventListener("change", (e) => {
            const file = e.target.files[0];
            if (!file) return;

            const reader = new FileReader();
            reader.onload = (event) => {
                try {
                    const data = JSON.parse(event.target.result);
                    // Minimally validate layout schema
                    if (!data.buildingName || !data.floors || !data.rooms || !data.corridors || !data.verticalConnectors || !data.corridorEdges) {
                        throw new Error("Missing required layout fields (buildingName, floors, rooms, corridors, verticalConnectors, corridorEdges)");
                    }
                    
                    // Save to local storage
                    localStorage.setItem("custom_indoor_layout", JSON.stringify(data));
                    
                    // Add or update the "local_storage" option in dropdown
                    let opt = Array.from(layoutSelect.options).find(o => o.value === "local_storage");
                    if (!opt) {
                        opt = document.createElement("option");
                        opt.value = "local_storage";
                        layoutSelect.appendChild(opt);
                    }
                    opt.textContent = `Saved: ${data.buildingName}`;
                    layoutSelect.value = "local_storage";

                    loadLayout(data);
                    showToast("Custom layout uploaded & saved locally!");
                } catch (err) {
                    console.error("JSON upload parse error:", err);
                    showToast("Failed to parse custom layout JSON: " + err.message);
                }
            };
            reader.readAsText(file);
        });
    }

    // Zoom controls
    document.getElementById("zoom-in").addEventListener("click", () => adjustZoom(0.1));
    document.getElementById("zoom-out").addEventListener("click", () => adjustZoom(-0.1));
    document.getElementById("zoom-reset").addEventListener("click", () => {
        zoomScale = 1.0;
        panX = 0;
        panY = 0;
        updateTransform();
    });

    // Panning controls (Mouse drag)
    const container = document.getElementById("campus-map-svg");
    container.addEventListener("mousedown", (e) => {
        isPanning = true;
        container.style.cursor = "grabbing";
        startPanX = e.clientX - panX;
        startPanY = e.clientY - panY;
    });

    window.addEventListener("mousemove", (e) => {
        if (!isPanning) return;
        panX = e.clientX - startPanX;
        panY = e.clientY - startPanY;
        updateTransform();
    });

    window.addEventListener("mouseup", () => {
        isPanning = false;
        container.style.cursor = "grab";
    });

    // Theme Toggle
    document.getElementById("theme-toggle").addEventListener("click", () => {
        const currentTheme = document.documentElement.getAttribute("data-theme") || "dark";
        const newTheme = currentTheme === "dark" ? "light" : "dark";
        document.documentElement.setAttribute("data-theme", newTheme);
        
        const icon = document.getElementById("theme-icon");
        if (newTheme === "light") {
            icon.setAttribute("data-lucide", "moon");
        } else {
            icon.setAttribute("data-lucide", "sun");
        }
        safeCreateIcons();
        showToast(`Switched to ${newTheme} mode`);
    });

    // Back to Search Button
    const backBtn = document.getElementById("back-to-search-btn");
    if (backBtn) {
        backBtn.addEventListener("click", () => {
            document.querySelector(".app-shell").classList.remove("show-map");
        });
    }
}


// --- 9. BOTTOM SHEET MECHANICS ---
let sheetState = 'peek';

function setupBottomSheet() {
    const sheet = document.getElementById("sidebar");
    const handle = document.getElementById("sheet-handle");
    if (!sheet || !handle) return;

    if (window.innerWidth >= 768) return;

    let startY = 0;
    let currentY = 0;
    let isDragging = false;

    handle.addEventListener("touchstart", (e) => {
        isDragging = true;
        startY = e.touches[0].clientY;
        sheet.style.transition = 'none';
    }, { passive: true });

    handle.addEventListener("touchmove", (e) => {
        if (!isDragging) return;
        currentY = e.touches[0].clientY;
        const delta = startY - currentY;
        
        const viewH = window.innerHeight;
        let peekH = 72;
        let currentSheetH;
        if (sheetState === 'peek') currentSheetH = peekH;
        else if (sheetState === 'mid') currentSheetH = viewH * 0.45;
        else currentSheetH = viewH * 0.85;

        let newH = currentSheetH + delta;
        newH = Math.max(peekH, Math.min(viewH * 0.85, newH));
        
        const translateY = viewH - newH;
        sheet.style.transform = `translateY(${translateY}px)`;
    }, { passive: true });

    handle.addEventListener("touchend", () => {
        isDragging = false;
        sheet.style.transition = '';
        const delta = startY - currentY;
        
        if (Math.abs(delta) < 30) return;
        
        if (delta > 0) {
            if (sheetState === 'peek') expandSheet('mid');
            else if (sheetState === 'mid') expandSheet('expanded');
        } else {
            if (sheetState === 'expanded') expandSheet('mid');
            else if (sheetState === 'mid') expandSheet('peek');
        }
    });

    handle.addEventListener("mousedown", (e) => {
        isDragging = true;
        startY = e.clientY;
        sheet.style.transition = 'none';
        e.preventDefault();
    });

    window.addEventListener("mousemove", (e) => {
        if (!isDragging) return;
        currentY = e.clientY;
        const delta = startY - currentY;
        const viewH = window.innerHeight;
        let peekH = 72;
        let currentSheetH;
        if (sheetState === 'peek') currentSheetH = peekH;
        else if (sheetState === 'mid') currentSheetH = viewH * 0.45;
        else currentSheetH = viewH * 0.85;

        let newH = currentSheetH + delta;
        newH = Math.max(peekH, Math.min(viewH * 0.85, newH));
        const translateY = viewH - newH;
        sheet.style.transform = `translateY(${translateY}px)`;
    });

    window.addEventListener("mouseup", () => {
        if (!isDragging) return;
        isDragging = false;
        sheet.style.transition = '';
        const delta = startY - currentY;
        
        if (Math.abs(delta) < 30) return;
        if (delta > 0) {
            if (sheetState === 'peek') expandSheet('mid');
            else if (sheetState === 'mid') expandSheet('expanded');
        } else {
            if (sheetState === 'expanded') expandSheet('mid');
            else if (sheetState === 'mid') expandSheet('peek');
        }
    });
}

function expandSheet(state) {
    const sheet = document.getElementById("sidebar");
    if (!sheet) return;

    sheet.classList.remove('mid', 'expanded');
    sheetState = state;
    
    if (state === 'mid') {
        sheet.classList.add('mid');
    } else if (state === 'expanded') {
        sheet.classList.add('expanded');
    }
}


// --- 10. TOUCH GESTURE SUPPORT ---

function setupTouchGestures() {
    const container = document.getElementById("campus-map-svg");
    if (!container) return;

    let touchStartDist = 0;
    let touchStartScale = 1;
    let singleTouchStart = null;

    container.addEventListener("touchstart", (e) => {
        if (e.touches.length === 2) {
            const dx = e.touches[0].clientX - e.touches[1].clientX;
            const dy = e.touches[0].clientY - e.touches[1].clientY;
            touchStartDist = Math.sqrt(dx * dx + dy * dy);
            touchStartScale = zoomScale;
            e.preventDefault();
        } else if (e.touches.length === 1) {
            singleTouchStart = {
                x: e.touches[0].clientX - panX,
                y: e.touches[0].clientY - panY
            };
        }
    }, { passive: false });

    container.addEventListener("touchmove", (e) => {
        if (e.touches.length === 2 && touchStartDist > 0) {
            const dx = e.touches[0].clientX - e.touches[1].clientX;
            const dy = e.touches[0].clientY - e.touches[1].clientY;
            const currentDist = Math.sqrt(dx * dx + dy * dy);
            const scaleFactor = currentDist / touchStartDist;
            zoomScale = Math.max(0.5, Math.min(3.0, touchStartScale * scaleFactor));
            updateTransform();
            e.preventDefault();
        } else if (e.touches.length === 1 && singleTouchStart) {
            panX = e.touches[0].clientX - singleTouchStart.x;
            panY = e.touches[0].clientY - singleTouchStart.y;
            updateTransform();
            e.preventDefault();
        }
    }, { passive: false });

    container.addEventListener("touchend", () => {
        touchStartDist = 0;
        singleTouchStart = null;
    });
}

function adjustZoom(delta) {
    zoomScale += delta;
    zoomScale = Math.max(0.5, Math.min(3.0, zoomScale));
    updateTransform();
}

function updateTransform() {
    const transformGroup = document.getElementById("map-transform-group");
    transformGroup.setAttribute("transform", `translate(${panX}, ${panY}) scale(${zoomScale})`);
}

function showToast(message) {
    const toast = document.getElementById("toast-alert");
    toast.querySelector("span").textContent = message;
    toast.className = "toast-msg show";
    
    if (toast.timeout) clearTimeout(toast.timeout);
    
    toast.timeout = setTimeout(() => {
        toast.className = "toast-msg";
    }, 3000);
}

// Dynamic building initialization
function initializeApp() {
    setupUIEventListeners();
    // setupBottomSheet(); // Disabled for horizontal screen transition
    setupTouchGestures();
    initFirebase();
    checkURLParams();

    // Check if custom layout exists in local storage
    const savedLayout = localStorage.getItem("custom_indoor_layout");
    if (savedLayout) {
        try {
            const data = JSON.parse(savedLayout);
            const layoutSelect = document.getElementById("layout-select");
            if (layoutSelect) {
                const opt = document.createElement("option");
                opt.value = "local_storage";
                opt.textContent = `Saved: ${data.buildingName}`;
                layoutSelect.appendChild(opt);
                layoutSelect.value = "local_storage";
            }
            loadLayout(data);
            return;
        } catch (e) {
            console.error("Error loading localStorage layout:", e);
            localStorage.removeItem("custom_indoor_layout");
        }
    }

    // Default fallback preset
    const initialUrl = document.getElementById("layout-select").value || "presets/college.json";
    fetchLayout(initialUrl + "?v=" + new Date().getTime());
}

window.addEventListener("DOMContentLoaded", initializeApp);


// =============================================================
// --- 11. LIVE USER LOCATION DOT ---
// =============================================================

let userPosition = {
    x: 0,
    y: 0,
    floor: 0,
    visible: false
};

/**
 * Creates (or re-creates) the SVG user dot on the current floor.
 * Safe to call after any renderFloorMap() call.
 */
function ensureUserDot() {
    const container = document.getElementById('map-transform-group');
    if (!container) return;

    // Remove stale dot element (SVG was wiped by renderFloorMap)
    const existing = document.getElementById('user-location-dot');
    if (existing) existing.remove();

    // Only draw when visible and on the currently-rendered floor
    if (!userPosition.visible || userPosition.floor !== currentFloor) return;

    const ns = 'http://www.w3.org/2000/svg';
    const g  = document.createElementNS(ns, 'g');
    g.setAttribute('id', 'user-location-dot');

    // Outer animated pulse ring
    const pulse = document.createElementNS(ns, 'circle');
    pulse.setAttribute('cx', userPosition.x);
    pulse.setAttribute('cy', userPosition.y);
    pulse.setAttribute('r', '18');
    pulse.setAttribute('class', 'user-dot-pulse');
    g.appendChild(pulse);

    // Accuracy halo (inner translucent ring)
    const halo = document.createElementNS(ns, 'circle');
    halo.setAttribute('cx', userPosition.x);
    halo.setAttribute('cy', userPosition.y);
    halo.setAttribute('r', '11');
    halo.setAttribute('class', 'user-dot-accuracy');
    g.appendChild(halo);

    // Solid center dot
    const inner = document.createElementNS(ns, 'circle');
    inner.setAttribute('cx', userPosition.x);
    inner.setAttribute('cy', userPosition.y);
    inner.setAttribute('r', '6');
    inner.setAttribute('class', 'user-dot-inner');
    g.appendChild(inner);

    // "You" label above the dot
    const label = document.createElementNS(ns, 'text');
    label.setAttribute('x', userPosition.x);
    label.setAttribute('y', userPosition.y - 22);
    label.setAttribute('class', 'user-dot-label');
    label.textContent = 'You';
    g.appendChild(label);

    container.appendChild(g);
}

/**
 * Updates the stored user position and refreshes the SVG dot.
 * Also triggers a Firebase sync (no-op if Firebase not configured).
 */
function updateUserDotPosition(x, y, floor) {
    userPosition.x       = x;
    userPosition.y       = y;
    userPosition.floor   = floor;
    userPosition.visible = true;

    syncPositionToFirebase(x, y, floor); // no-op when Firebase disabled
    ensureUserDot();
}

/**
 * Resolves a room ID to map coordinates and sets the user dot there.
 * Switches floor view if the room is on a different floor.
 */
function setUserPosition(roomId) {
    const room = ROOMS.find(r => r.id === roomId);
    if (room) {
        // Support rooms that have w/h (old schema) and those that don't (new schema)
        const cx = (room.w != null) ? room.x + room.w / 2 : room.x;
        const cy = (room.h != null) ? room.y + room.h / 2 : room.y;
        updateUserDotPosition(cx, cy, room.floor);
        if (room.floor !== currentFloor) {
            renderFloorMap(room.floor);
        }
        showToast(`\uD83D\uDCCD You are at: ${room.name}`);
        return;
    }

    // Fallback: try looking up by node ID
    const node = NODES[roomId];
    if (node) {
        updateUserDotPosition(node.x, node.y, node.floor);
        if (node.floor !== currentFloor) renderFloorMap(node.floor);
        showToast('\uD83D\uDCCD Position updated from node');
    }
}

/** Wrapper called by the "I'm Here" button in the room detail card. */
function setUserPositionFromSelected() {
    if (selectedRoomId) {
        setUserPosition(selectedRoomId);
        closeDetailCard();
    }
}

/** Wrapper called by the "Show QR" button in the room detail card. */
function showQRCodeForSelected() {
    if (selectedRoomId) {
        showQRCode(selectedRoomId);
    }
}


// =============================================================
// --- 12. QR CODE GENERATION ---
// =============================================================

/**
 * Opens the QR modal and renders a QR code for the given room.
 * The QR encodes a deep-link URL: <app-url>?room=<roomId>
 */
function showQRCode(roomId) {
    const room = ROOMS.find(r => r.id === roomId);
    if (!room) { showToast('Room not found'); return; }

    const modal       = document.getElementById('qr-modal');
    const qrContainer = document.getElementById('qr-code-container');
    const qrRoomName  = document.getElementById('qr-room-name');
    const qrUrlText   = document.getElementById('qr-url-text');

    // Clear any previously-rendered QR
    qrContainer.innerHTML = '';
    qrRoomName.textContent = room.name;

    // Build deep-link URL
    const baseUrl = window.location.origin + window.location.pathname;
    const qrUrl   = `${baseUrl}?room=${encodeURIComponent(room.id)}`;
    qrUrlText.textContent = qrUrl;

    if (typeof QRCode !== 'undefined') {
        new QRCode(qrContainer, {
            text:         qrUrl,
            width:        200,
            height:       200,
            colorDark:    '#1a1a2e',
            colorLight:   '#ffffff',
            correctLevel: QRCode.CorrectLevel.H
        });
    } else {
        qrContainer.innerHTML = `
            <p style="color:var(--danger);font-size:12px;text-align:center;padding:16px;">
                QRCode library not loaded.<br>Check internet connection.
            </p>`;
    }

    modal.style.display = 'flex';
    safeCreateIcons();
}

/** Closes the QR code modal. */
function closeQRModal() {
    const modal = document.getElementById('qr-modal');
    if (modal) modal.style.display = 'none';
}


// =============================================================
// --- 12b. GENERATE ALL QR CODES ---
// =============================================================

/**
 * Opens a full-screen modal containing one QR code per room (all 99).
 * QR codes are rendered lazily in batches to keep the UI responsive.
 */
function generateAllQRCodes() {
    const modal = document.getElementById('qr-all-modal');
    if (!modal) { showToast('QR all-rooms modal not found'); return; }

    const grid = document.getElementById('qr-all-grid');
    grid.innerHTML = '';

    const baseUrl = window.location.origin + window.location.pathname;

    // Group rooms by floor for display
    const floors = buildingLayout ? buildingLayout.floors : [];
    floors.forEach(floorDef => {
        const floorRooms = ROOMS.filter(r => r.floor === floorDef.id);
        if (floorRooms.length === 0) return;

        const header = document.createElement('div');
        header.className = 'qr-floor-header';
        header.textContent = floorDef.name + ` (${floorRooms.length} rooms)`;
        grid.appendChild(header);

        floorRooms.forEach(room => {
            const card = document.createElement('div');
            card.className = 'qr-all-card';

            const qrDiv = document.createElement('div');
            qrDiv.className = 'qr-all-code';
            qrDiv.id = `qr-all-${room.id}`;

            const lbl = document.createElement('div');
            lbl.className = 'qr-all-label';
            lbl.innerHTML = `<strong>${room.id}</strong><br>${room.name}`;

            card.appendChild(qrDiv);
            card.appendChild(lbl);
            grid.appendChild(card);

            // Render QR lazily using IntersectionObserver for performance
            if (typeof QRCode !== 'undefined') {
                const observer = new IntersectionObserver((entries, obs) => {
                    entries.forEach(entry => {
                        if (entry.isIntersecting) {
                            const qrUrl = `${baseUrl}?room=${encodeURIComponent(room.id)}`;
                            try {
                                new QRCode(qrDiv, {
                                    text: qrUrl,
                                    width: 110,
                                    height: 110,
                                    colorDark: '#1a1a2e',
                                    colorLight: '#ffffff',
                                    correctLevel: QRCode.CorrectLevel.M
                                });
                            } catch(e) { /* already rendered */ }
                            obs.unobserve(entry.target);
                        }
                    });
                }, { threshold: 0.1 });
                observer.observe(qrDiv);
            } else {
                qrDiv.innerHTML = `<p style="font-size:10px;color:var(--danger);padding:8px;">QRCode lib not loaded</p>`;
            }
        });
    });

    modal.style.display = 'flex';
}

/** Closes the all-QR modal. */
function closeAllQRModal() {
    const modal = document.getElementById('qr-all-modal');
    if (modal) modal.style.display = 'none';
}


// =============================================================
// --- 13. QR CODE SCANNER ---
// =============================================================

let qrScanStream   = null; // active MediaStream
let qrAnimFrame    = null; // rAF handle
let qrScanSuccess  = false; // guard against double-fire

/**
 * Opens the camera scanner overlay and starts the scan loop.
 * Uses jsQR for frame-by-frame QR detection (no server calls).
 */
function openQRScanner() {
    qrScanSuccess = false;

    const overlay = document.getElementById('qr-scanner-overlay');
    if (overlay) overlay.style.display = 'flex';
    safeCreateIcons();

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        showToast('\u26A0\uFE0F Camera API not available (HTTPS required on mobile)');
        closeQRScanner();
        return;
    }

    navigator.mediaDevices.getUserMedia({
        video: {
            facingMode: { ideal: 'environment' }, // prefer rear camera
            width:  { ideal: 1280 },
            height: { ideal: 720 }
        }
    }).then(stream => {
        qrScanStream = stream;
        const video = document.getElementById('qr-video');
        video.srcObject = stream;
        video.setAttribute('playsinline', true);
        video.play()
            .then(() => { qrAnimFrame = requestAnimationFrame(_doQRScanFrame); })
            .catch(err => { showToast('Video play error: ' + err.message); closeQRScanner(); });
    }).catch(err => {
        showToast('Camera error: ' + err.message);
        closeQRScanner();
    });
}

/** Per-frame QR detection loop (runs via requestAnimationFrame). */
function _doQRScanFrame() {
    if (qrScanSuccess) return;

    const video  = document.getElementById('qr-video');
    const canvas = document.getElementById('qr-canvas');
    if (!video || !canvas || video.readyState !== video.HAVE_ENOUGH_DATA) {
        qrAnimFrame = requestAnimationFrame(_doQRScanFrame);
        return;
    }

    const ctx = canvas.getContext('2d');
    canvas.width  = video.videoWidth;
    canvas.height = video.videoHeight;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    if (typeof jsQR !== 'undefined') {
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(imageData.data, imageData.width, imageData.height, {
            inversionAttempts: 'dontInvert'
        });
        if (code && code.data) {
            qrScanSuccess = true;
            _handleQRResult(code.data);
            return; // stop loop
        }
    }

    qrAnimFrame = requestAnimationFrame(_doQRScanFrame);
}

let qrPickupCallback = null;

/** Parses the QR payload and sets user position. */
function _handleQRResult(data) {
    closeQRScanner();
    let scannedRoom = data;
    try {
        const url       = new URL(data);
        const roomParam = url.searchParams.get('room');
        if (roomParam) scannedRoom = decodeURIComponent(roomParam);
    } catch (e) {}

    if (typeof qrPickupCallback === "function") {
        const cb = qrPickupCallback;
        qrPickupCallback = null;
        cb(scannedRoom);
        return;
    }

    try {
        const url       = new URL(data);
        const roomParam = url.searchParams.get('room');
        if (roomParam) {
            setUserPosition(decodeURIComponent(roomParam));
            showToast('\u2705 QR scanned — position anchored!');
        } else {
            showToast('QR has no room parameter');
        }
    } catch (e) {
        // Payload is a raw room ID (not a URL)
        if (ROOMS.find(r => r.id === data)) {
            setUserPosition(data);
            showToast('\u2705 QR scanned — position anchored!');
        } else {
            showToast('Unrecognized QR: ' + data.slice(0, 30));
        }
    }
}

/** Stops the camera and closes the scanner overlay. */
function closeQRScanner() {
    const overlay = document.getElementById('qr-scanner-overlay');
    if (overlay) overlay.style.display = 'none';

    if (qrScanStream) {
        qrScanStream.getTracks().forEach(t => t.stop());
        qrScanStream = null;
    }
    if (qrAnimFrame) {
        cancelAnimationFrame(qrAnimFrame);
        qrAnimFrame = null;
    }
}


// =============================================================
// --- 14. FIREBASE REALTIME DATABASE SYNC ---
// =============================================================

let firebaseDB        = null;
let firebaseUserRef   = null;
let firebaseSessionId = null;

/**
 * Initializes the Firebase connection and sets up the user session ref.
 * Gracefully no-ops when FIREBASE_ENABLED = false in firebase-config.js.
 */
function initFirebase() {
    if (typeof FIREBASE_ENABLED === 'undefined' || !FIREBASE_ENABLED) {
        console.info(
            '%c[IndoorNav] Firebase sync disabled. ' +
            'Set FIREBASE_ENABLED = true in firebase-config.js to enable live position sharing.',
            'color:#6366f1;font-weight:600'
        );
        return;
    }

    if (typeof firebase === 'undefined') {
        console.warn('[IndoorNav] Firebase SDK not loaded. Check CDN scripts in index.html.');
        return;
    }

    try {
        if (!firebase.apps || firebase.apps.length === 0) {
            firebase.initializeApp(FIREBASE_CONFIG);
        }

        firebaseDB = firebase.database();

        // Persist session ID across page refreshes
        let sid = sessionStorage.getItem('indoornav_sid');
        if (!sid) {
            sid = 'u_' + Math.random().toString(36).slice(2, 9) + '_' + Date.now();
            sessionStorage.setItem('indoornav_sid', sid);
        }
        firebaseSessionId = sid;
        firebaseUserRef   = firebaseDB.ref('users/' + sid);

        // Auto-remove when user disconnects
        firebaseUserRef.onDisconnect().remove();

        // Set initial presence record
        firebaseUserRef.set({
            sessionId: sid,
            online:    true,
            x: 0, y: 0, floor: 0,
            ts: firebase.database.ServerValue.TIMESTAMP
        });

        showToast('\uD83D\uDD25 Firebase sync active!');
        console.info('[IndoorNav] Firebase connected. Session ID:', sid);
    } catch (err) {
        console.error('[IndoorNav] Firebase init error:', err);
    }
}

/**
 * Pushes the current (x, y, floor) to Firebase Realtime DB.
 * Called automatically by updateUserDotPosition(). No-op if not connected.
 */
function syncPositionToFirebase(x, y, floor) {
    if (!firebaseUserRef) return;
    firebaseUserRef.update({
        x:     Math.round(x),
        y:     Math.round(y),
        floor: floor,
        ts:    firebase.database.ServerValue.TIMESTAMP
    }).catch(err => console.error('[IndoorNav] Firebase sync error:', err));
}


// =============================================================
// --- 15. PDR LIVE TRACKING (DeviceMotion + DeviceOrientation) ---
// =============================================================

/**
 * Pedestrian Dead Reckoning (PDR) module.
 * Detects walking steps via accelerometer peaks and tracks compass heading
 * to compute new map coordinates from the last known anchor position.
 *
 * Accuracy note: PDR accumulates drift over time. Scanning a QR code
 * re-anchors position and resets accumulated error.
 */
const pdr = {
    active:        false,
    heading:       0,     // compass bearing (degrees, 0 = North, clockwise)
    stepLength:    22,    // map-pixels per step (tune to match your map's scale)
    stepCount:     0,
    inPeak:        false, // peak-detection latch
    lastStepTime:  0,
    peakThreshold: 11.8,  // m/s² — total accel magnitude triggering a step
    minStepGap:    280    // ms  — debounce period between steps
};

/** Starts PDR. Requests iOS 13+ permission when required. */
function startPDR() {
    if (pdr.active) { stopPDR(); return; }

    if (!userPosition.visible) {
        showToast("\u26A0\uFE0F Scan a QR code or tap 'I'm Here' on a room first!");
        return;
    }

    // iOS 13+ requires explicit gesture-triggered permission
    if (typeof DeviceMotionEvent !== 'undefined' &&
        typeof DeviceMotionEvent.requestPermission === 'function') {
        DeviceMotionEvent.requestPermission()
            .then(state => {
                if (state === 'granted') _activatePDR();
                else showToast('Motion sensor permission denied');
            })
            .catch(err => showToast('Permission error: ' + err.message));
    } else {
        _activatePDR();
    }
}

/** Activates the PDR listeners and updates the UI. */
function _activatePDR() {
    pdr.active    = true;
    pdr.stepCount = 0;
    pdr.inPeak    = false;

    window.addEventListener('devicemotion',      _onDeviceMotion,      { passive: true });
    window.addEventListener('deviceorientation', _onDeviceOrientation, { passive: true });

    const btn = document.getElementById('pdr-toggle-btn');
    if (btn) { btn.classList.add('active'); btn.title = 'Stop Live Tracking'; }

    const badge = document.getElementById('pdr-status-badge');
    if (badge) badge.style.display = 'flex';

    showToast('\uD83D\uDCE1 PDR live tracking — walk to move the dot!');
}

/** Stops PDR and cleans up listeners. */
function stopPDR() {
    pdr.active = false;
    window.removeEventListener('devicemotion',      _onDeviceMotion);
    window.removeEventListener('deviceorientation', _onDeviceOrientation);

    const btn = document.getElementById('pdr-toggle-btn');
    if (btn) { btn.classList.remove('active'); btn.title = 'Start Live Tracking'; }

    const badge = document.getElementById('pdr-status-badge');
    if (badge) badge.style.display = 'none';

    showToast('\uD83D\uDCE1 Live tracking stopped');
}

/**
 * DeviceMotion handler — peak detection algorithm.
 * A "step" is registered when total acceleration crosses the threshold
 * after a minimum gap since the last step (debounce).
 */
function _onDeviceMotion(e) {
    if (!pdr.active) return;

    const acc = e.accelerationIncludingGravity;
    if (!acc || acc.x === null) return;

    const mag = Math.sqrt(acc.x * acc.x + acc.y * acc.y + acc.z * acc.z);
    const now = Date.now();

    // Detect upward peak (heel-strike phase of gait cycle)
    if (mag > pdr.peakThreshold && !pdr.inPeak && (now - pdr.lastStepTime) > pdr.minStepGap) {
        pdr.inPeak       = true;
        pdr.lastStepTime = now;
        pdr.stepCount++;
        _applyStep();

        const counter = document.getElementById('pdr-step-count');
        if (counter) counter.textContent = `${pdr.stepCount} steps`;
    }

    // Reset peak latch once magnitude drops below threshold
    if (mag < (pdr.peakThreshold - 0.9)) pdr.inPeak = false;
}

/**
 * DeviceOrientation handler — extracts compass heading from `alpha`.
 * `alpha` is degrees from North, increasing clockwise (0–360).
 */
function _onDeviceOrientation(e) {
    if (!pdr.active || e.alpha === null) return;
    pdr.heading = e.alpha;

    const headingEl = document.getElementById('pdr-heading');
    if (headingEl) {
        const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
        headingEl.textContent = dirs[Math.round(e.alpha / 45) % 8];
    }
}

/**
 * Applies one step to the user's map position.
 * SVG coordinate system: x increases East, y increases South.
 * Device heading: 0=North → dy=-1, 90=East → dx=+1, 180=South → dy=+1, 270=West → dx=-1
 */
function _applyStep() {
    const rad = pdr.heading * (Math.PI / 180);
    const dx  =  Math.sin(rad) * pdr.stepLength;
    const dy  = -Math.cos(rad) * pdr.stepLength;

    const newX = Math.max(20, Math.min(780, userPosition.x + dx));
    const newY = Math.max(20, Math.min(480, userPosition.y + dy));

    updateUserDotPosition(newX, newY, userPosition.floor);
}

/**
 * Reads ?room=<id> from the URL (set by QR code deep-links).
 * Waits until the layout JSON is loaded before setting position.
 */
function checkURLParams() {
    const params    = new URLSearchParams(window.location.search);
    const roomParam = params.get('room');
    if (!roomParam) return;

    const trySet = () => {
        if (ROOMS.length > 0) {
            setUserPosition(decodeURIComponent(roomParam));
            showToast('\uD83D\uDCCD Position set from QR link!');
        } else {
            setTimeout(trySet, 400); // retry until layout loaded
        }
    };
    setTimeout(trySet, 800);
}
