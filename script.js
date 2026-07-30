import * as THREE from "three";

const CONFIG = {
	laneWidth: 2.5,
	cameraOffset: { x: 0, y: 4, z: 10 },
	gravity: 0.015,
	jumpPower: 0.35,
	baseSpeed: 0.2,
	speedInc: 0.0001,
	floorLength: 400,
	fogDensity: 0.02
};


let state = {
	isPlaying: false,
	score: 0,
	speed: CONFIG.baseSpeed,
	lane: 0, 
	currentLaneX: 2,
	isJumping: false,
	jumpVel: 0,
	playerY: 0,
	theme: null
};


const Score = document.getElementById("score");
const ScoreFinal = document.getElementById("final-score");
const uiScore = document.getElementById("score-display");
const uiStart = document.getElementById("start-screen");
const uiGameOver = document.getElementById("game-over-screen");

let scene,camera,renderer,player,floorGroups = [];
let decorationMeshType, obstacleMeshType;


const THEMES = [
	{
		name: "Background",
		 sky: 0x87ceeb,
		 ground: 0xd2691e,
		obstacle: 0xff0000,
		decor: 0x25d445
	},
	

];

function init() {
	
	scene = new THREE.Scene();//Scenes allow you to set up what is to be rendered and where by three.js. This is where you place 3D objects like meshes, lines or lights.
	camera = new THREE.PerspectiveCamera(60,window.innerWidth / window.innerHeight,0.1,100);
	// This projection mode is designed to mimic the way the human eye sees.
	camera.position.set(CONFIG.cameraOffset.x,CONFIG.cameraOffset.y,	CONFIG.cameraOffset.z);
	camera.lookAt(0, 0, -5);

	// Renderer
	renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
	renderer.setSize(window.innerWidth, window.innerHeight);
	renderer.shadowMap.enabled = true;
	renderer.shadowMap.type = THREE.PCFSoftShadowMap;
	document.getElementById("game-container").appendChild(renderer.domElement);

	// Lights
	const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
	scene.add(ambientLight);

	const dirLight = new THREE.DirectionalLight(0xffffff, 0.8);
	dirLight.position.set(10, 20, 10);
	dirLight.castShadow = true;
	dirLight.shadow.mapSize.width = 1024;
	dirLight.shadow.mapSize.height = 1024;
	scene.add(dirLight);

	renderer.render(scene, camera);

	window.addEventListener("resize", onWindowResize, false);

	document.addEventListener("keydown", handleInput);

	document.getElementById("start-btn").addEventListener("click", startGame);
	document.getElementById("restart-btn").addEventListener("click", startGame);
}

function onWindowResize() {
	camera.aspect = window.innerWidth / window.innerHeight;
	camera.updateProjectionMatrix();
	renderer.setSize(window.innerWidth, window.innerHeight);
}

//Logic

function Theme() {
	return THEMES[0];
}

function createPlayer() {
	if (player) scene.remove(player);

	const group = new THREE.Group();//Its purpose is to make working with groups of objects syntactically clearer.
	const mat = new THREE.MeshStandardMaterial({color: 0x90ee90,});
	// Body
	const bodyGeo = new THREE.BoxGeometry(2, 2, 2);
	const body = new THREE.Mesh(bodyGeo, mat);
	body.position.y = 1;
	body.castShadow = true;
	group.add(body);
	scene.add(group);
	return group;
}

function createObstacleMesh() {
	// Randomize obstacle 
	const type = Math.floor(Math.random() * 3);
	const geo =
		type === 0
			? new THREE.ConeGeometry(0.5, 1, 6) // Spike
			: type === 1
			? new THREE.BoxGeometry(1, 1, 1) // Cube
			: new THREE.CylinderGeometry(0.5, 0.5, 1, 6); // Barrel

	const mat = new THREE.MeshStandardMaterial({color: 0x000000,});
	const mesh = new THREE.Mesh(geo, mat);
	return mesh;
}

function createDecorationMesh() {
	// Trees or Pillars
	const group = new THREE.Group();
	const trunkMat = new THREE.MeshStandardMaterial({color: 0x5d4037,flatShading: true});
	const trunkGeo = new THREE.CylinderGeometry(0.2, 0.3, 1.5, 5);
	const trunk = new THREE.Mesh(trunkGeo, trunkMat);
	trunk.position.y = 0.75;
	trunk.castShadow = true;
	group.add(trunk);

	const leavesMat = new THREE.MeshStandardMaterial({color: state.theme.decor,flatShading: true});
	const leavesGeo = new THREE.DodecahedronGeometry(0.8);
	const leaves = new THREE.Mesh(leavesGeo, leavesMat);
	leaves.position.y = 1.8;
	leaves.castShadow = true;
	group.add(leaves);

	return group;
}
let worldObjects = [];
let spawnTimer = 0;
let lastObstacleLane = -99;

function spawnRow() {
	const zStart = -40;
	// Left 
	if (Math.random() > 0.3) {
		const deco = createDecorationMesh(); 
		deco.position.set(-5 - Math.random() * 5, 0, zStart);
		scene.add(deco);
		worldObjects.push({ mesh: deco, type: "decor" });
	}

	// Right
	if (Math.random() > 0.3) {
		const deco = createDecorationMesh();
		deco.position.set(5 + Math.random() * 5, 0, zStart);
		scene.add(deco);
		worldObjects.push({ mesh: deco, type: "decor" });
	}

	// Obstacle Logic
	// Chance to spawn obstacle
	if (Math.random() > 0.3) {//70 percent empty chance
		// Pick lane
		let lane = Math.floor(Math.random() * 3) - 1; // -1, 0, 1
		const obs = createObstacleMesh();
		obs.position.set(lane * CONFIG.laneWidth, 0.5, zStart);
		scene.add(obs);
		worldObjects.push({ mesh: obs, type: "obstacle", lane: lane, passed: false });
	}
}

function startGame() {
	if (state.isPlaying) return;

	// Reset State
	state = {
		isPlaying: true,
		score: 0,
		speed: CONFIG.baseSpeed,
		lane: 0,
		currentLaneX: 0,
		isJumping: false,
		jumpVel: 0,
		playerY: 0,
		theme:Theme()
	};

	// UI
	uiStart.classList.add("hidden");
	uiGameOver.classList.add("hidden");
	uiScore.classList.remove("hidden");
	Score.innerText = "0";

	// Environment Setup
	scene.background = new THREE.Color(state.theme.sky);
	scene.fog = new THREE.Fog(state.theme.sky, 10, 50);

	// Floor
	// Remove old floor
	floorGroups.forEach((f) => scene.remove(f));
	floorGroups = [];

	// Add Infinite Floor
	const planeGeo = new THREE.PlaneGeometry(100, 200);
	const planeMat = new THREE.MeshStandardMaterial({color: state.theme.ground,roughness: 1,shading: THREE.FlatShading});
	const floor = new THREE.Mesh(planeGeo, planeMat);
	floor.rotation.x = -Math.PI / 2;
	floor.position.z = -50;
	floor.receiveShadow = true;
	scene.add(floor);
	floorGroups.push(floor);


	// Player
	player = createPlayer();
	player.position.set(0, 0, 0);

	// Clear Objects
	worldObjects.forEach((obj) => scene.remove(obj.mesh));
	worldObjects = [];

	// Loop
	lastTime = Date.now();
	animate();
}

function gameOver() {
	state.isPlaying = false;
	uiGameOver.classList.remove("hidden");
	uiScore.classList.add("hidden");
	ScoreFinal.innerText = Math.floor(state.score);
}

function handleInput(e) {
	if (e.code === "ArrowLeft") {
		if (state.lane > -1) state.lane--;
	} 
	else if (e.code === "ArrowRight") {
		if (state.lane < 1) state.lane++;
	}
	 else if (e.code === "ArrowUp") {
		if (!state.isJumping) {
			state.isJumping = true;
			state.jumpVel = CONFIG.jumpPower;
		}
	}
}

let lastTime = 0;

function animate() {
	if (!state.isPlaying) return;
	requestAnimationFrame(animate);
	state.score += state.speed;
	state.speed += CONFIG.speedInc;
	Score.innerText = Math.floor(state.score);

	
	const targetX = state.lane * CONFIG.laneWidth;
	state.currentLaneX += (targetX - state.currentLaneX) * 0.15;
	player.position.x = state.currentLaneX;

	// Player Jump Physics
	if (state.isJumping) {
		state.playerY += state.jumpVel;
		state.jumpVel -= CONFIG.gravity;
		if (state.playerY <= 0) {
			state.playerY = 0;
			state.isJumping = false;
		}
	} 
	player.position.y = state.playerY + 0.5; 
	// Spawn World
	spawnTimer += state.speed;
	if (spawnTimer > 3) {
		// Distance between rows
		spawnRow();
		spawnTimer = 0;
	}

	// Move World Objects
	for (let i = worldObjects.length - 1; i >= 0; i--) {
		const obj = worldObjects[i];
		obj.mesh.position.z += state.speed * 2; 

		if (obj.type === "obstacle") {
			
			if (obj.mesh.position.z > -0.8 && obj.mesh.position.z < 0.8) {
			
				const dx = Math.abs(player.position.x - obj.mesh.position.x);
				const dy = Math.abs(player.position.y - obj.mesh.position.y);

				// Hitbox size approx 0.8 width
				if (dx < 0.8 && dy < 0.8) {
					gameOver();
				}
			}
		}

		// Cleanup
		if (obj.mesh.position.z > 10) {
			scene.remove(obj.mesh);
			worldObjects.splice(i, 1);
		}
	}

	renderer.render(scene, camera);
}

init();
