class Visualizer {
    constructor(containerId) {
        this.container = document.getElementById(containerId);
        
        // Configuration
        this.widthSegments = 128;  // X-axis resolution (frequencies mapped here)
        this.depthSegments = 120;  // Z-axis resolution (history rows)
        this.planeWidth = 100;
        this.planeDepth = 80;
        this.maxAmplitude = 15;    // Max peak height

        this.initScene();
        this.initGeometry();
        this.initBackgroundLines();
        
        window.addEventListener('resize', () => this.onWindowResize(), false);
    }

    initScene() {
        this.scene = new THREE.Scene();
        // Dark background
        const isDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
        this.scene.background = new THREE.Color(isDark ? 0x050505 : 0xf0f0f0);

        this.camera = new THREE.PerspectiveCamera(50, this.container.clientWidth / this.container.clientHeight, 0.1, 1000);
        // Fixed camera perspective matching the reference
        this.camera.position.set(85, 50, 65);
        this.camera.lookAt(0, -10, -20);

        this.renderer = new THREE.WebGLRenderer({ antialias: true });
        this.renderer.setSize(this.container.clientWidth, this.container.clientHeight);
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        this.container.appendChild(this.renderer.domElement);
    }

    initGeometry() {
        // Create flat plane
        this.geometry = new THREE.PlaneGeometry(
            this.planeWidth, 
            this.planeDepth, 
            this.widthSegments, 
            this.depthSegments
        );

        // Rotate plane so it lies on the X-Z axis
        this.geometry.rotateX(-Math.PI / 2);

        // Custom Shader Material for amplitude-based coloring
        this.material = new THREE.ShaderMaterial({
            uniforms: {
                uMaxAmplitude: { value: this.maxAmplitude }
            },
            vertexShader: `
                varying float vAmp;
                void main() {
                    vAmp = position.y; // Height represents amplitude after our X rotation
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                }
            `,
            fragmentShader: `
                uniform float uMaxAmplitude;
                varying float vAmp;

                // Color palette based on height (Dark blue -> Cyan -> Green -> Yellow -> Red)
                vec3 getHeatmapColor(float t) {
                    t = clamp(t, 0.0, 1.0);
                    
                    vec3 c0 = vec3(0.0, 0.0, 0.1);    // Very Dark Blue
                    vec3 c1 = vec3(0.1, 0.1, 0.6);    // Blue/Purple
                    vec3 c2 = vec3(0.0, 0.7, 0.8);    // Cyan
                    vec3 c3 = vec3(0.0, 0.9, 0.2);    // Green
                    vec3 c4 = vec3(1.0, 0.8, 0.0);    // Yellow
                    vec3 c5 = vec3(1.0, 0.4, 0.0);    // Orange
                    vec3 c6 = vec3(0.9, 0.0, 0.0);    // Red
                    
                    float step = t * 6.0;
                    int idx = int(step);
                    float f = fract(step);
                    
                    if (idx == 0) return mix(c0, c1, f);
                    if (idx == 1) return mix(c1, c2, f);
                    if (idx == 2) return mix(c2, c3, f);
                    if (idx == 3) return mix(c3, c4, f);
                    if (idx == 4) return mix(c4, c5, f);
                    if (idx == 5) return mix(c5, c6, f);
                    return c6;
                }

                void main() {
                    float intensity = vAmp / uMaxAmplitude;
                    gl_FragColor = vec4(getHeatmapColor(intensity), 1.0);
                }
            `,
            wireframe: false,
            side: THREE.DoubleSide
        });

        this.mesh = new THREE.Mesh(this.geometry, this.material);
        // Move slightly back to center the visualizer
        this.mesh.position.z = -this.planeDepth / 2 + 10;
        this.scene.add(this.mesh);
    }

    initBackgroundLines() {
        // Vertical grid lines to give it a scientific/reference look
        const gridHelper = new THREE.GridHelper(100, 20, isDark ? 0x333333 : 0xcccccc, isDark ? 0x222222 : 0xdddddd);
        gridHelper.position.y = -2;
        gridHelper.position.z = -20;
        this.scene.add(gridHelper);

        const verticalGrid = new THREE.GridHelper(100, 20, isDark ? 0x333333 : 0xcccccc, isDark ? 0x222222 : 0xdddddd);
        verticalGrid.rotation.x = Math.PI / 2;
        verticalGrid.position.z = -50;
        verticalGrid.position.y = 20;
        this.scene.add(verticalGrid);
    }

    update(frequencyData) {
        if (!frequencyData) return;

        const positions = this.geometry.attributes.position.array;
        
        // 1. Shift all rows backward (Z-axis history)
        // Vertices are stored linearly. Row length = (widthSegments + 1)
        const rowLen = this.widthSegments + 1;
        
        for (let row = this.depthSegments; row > 0; row--) {
            for (let col = 0; col < rowLen; col++) {
                const destIdx = (row * rowLen + col) * 3 + 1; // +1 for Y axis (height)
                const srcIdx = ((row - 1) * rowLen + col) * 3 + 1;
                positions[destIdx] = positions[srcIdx];
            }
        }

        // 2. Map FFT data logarithmically to the front row (Row 0)
        const audioDataLength = frequencyData.length;
        const minFreq = 20;
        const maxFreq = 20000;
        const nyquist = 22050; // Approx Nyquist frequency for 44.1kHz
        
        const minLog = Math.log10(minFreq);
        const maxLog = Math.log10(maxFreq);

        for (let col = 0; col < rowLen; col++) {
            // Map column index to logarithmic frequency
            const pct = col / this.widthSegments;
            const logFreq = minLog + pct * (maxLog - minLog);
            const freq = Math.pow(10, logFreq);
            
            // Map frequency to FFT bin and average 2 adjacent samples
            let binIndex = Math.floor((freq / nyquist) * audioDataLength);
            binIndex = Math.max(0, Math.min(binIndex, audioDataLength - 2));

            const amplitude = (frequencyData[binIndex] + frequencyData[binIndex + 1]) / 2;

            
            // Normalize amplitude and scale by max amplitude
            // Apply slight exponential curve to visually separate peaks from noise
            const normalized = amplitude / 255.0;
            const height = Math.pow(normalized, 1.5) * this.maxAmplitude;

            const idx = col * 3 + 1; // Row 0, Y axis
            positions[idx] = height;
        }

        this.geometry.attributes.position.needsUpdate = true;
    }

    render() {
        this.renderer.render(this.scene, this.camera);
    }

    onWindowResize() {
        this.camera.aspect = this.container.clientWidth / this.container.clientHeight;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(this.container.clientWidth, this.container.clientHeight);
    }
}

window.Visualizer = Visualizer;
