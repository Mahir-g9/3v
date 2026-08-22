class AudioSystem {
    constructor() {
        this.audioElement = new Audio();
        this.audioContext = null;
        this.analyser = null;
        this.source = null;
        
        this.isPlaying = false;
        this.isLoaded = false;
        
        // Use a large FFT size to get thousands of bins
        this.fftSize = 4096; 
        this.frequencyData = null;
        
        this.onReady = null;
        this.onEnd = null;

        this.setupAudioElement();
    }

    setupAudioElement() {
        this.audioElement.addEventListener('ended', () => {
            this.isPlaying = false;
            if (this.onEnd) this.onEnd();
        });
    }

    initContext() {
        if (!this.audioContext) {
            this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
            this.analyser = this.audioContext.createAnalyser();
            this.analyser.fftSize = this.fftSize;
            this.analyser.smoothingTimeConstant = 0.85; // Smooths rapid fluctuations
            
            this.source = this.audioContext.createMediaElementSource(this.audioElement);
            this.source.connect(this.analyser);
            this.analyser.connect(this.audioContext.destination);
            
            this.frequencyData = new Uint8Array(this.analyser.frequencyBinCount);
        }
    }

    async loadFile(file) {
        if (this.audioElement.src) {
            URL.revokeObjectURL(this.audioElement.src);
        }
        
        const url = URL.createObjectURL(file);
        this.audioElement.src = url;
        this.audioElement.load();
        this.isLoaded = true;

        // Initialize context on user interaction (file load)
        this.initContext();
        if (this.audioContext.state === 'suspended') {
            await this.audioContext.resume();
        }

        if (this.onReady) this.onReady();
    }

    play() {
        if (!this.isLoaded) return;
        this.audioContext.resume().then(() => {
            this.audioElement.play();
            this.isPlaying = true;
        });
    }

    pause() {
        if (!this.isLoaded) return;
        this.audioElement.pause();
        this.isPlaying = false;
    }

    seek(time) {
        if (!this.isLoaded) return;
        this.audioElement.currentTime = time;
    }

    setPlaybackRate(rate) {
        this.audioElement.playbackRate = rate;
    }

    getFrequencies() {
        if (!this.analyser) return null;
        this.analyser.getByteFrequencyData(this.frequencyData);
        return this.frequencyData;
    }

    getCurrentTime() {
        return this.audioElement.currentTime;
    }

    getDuration() {
        return this.audioElement.duration || 0;
    }
}

window.AudioSystem = AudioSystem;
