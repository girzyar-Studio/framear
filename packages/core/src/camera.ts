// Rear camera as a playing <video>. Phones stop the camera when the page is hidden (app switch,
// screen lock); when the page becomes visible again the camera is reopened into the same <video>.

export interface CameraOptions {
  facingMode?: 'environment' | 'user';
  /** Requested size; the phone may deliver something else. */
  width?: number;
  height?: number;
}

export class Camera {
  readonly video: HTMLVideoElement;
  private stream: MediaStream | null = null;
  private running = false;
  private readonly onVisibility = () => {
    if (document.visibilityState === 'visible' && this.running && !this.isLive()) {
      this.open().catch((err) => this.onError?.(err));
    }
  };
  // Release the camera when the page goes away; a page closed with the camera still open was seen to
  // block the next page's camera (Chrome). If the page comes back (back button), onVisibility reopens it.
  private readonly onPageHide = () => this.stream?.getTracks().forEach((t) => t.stop());

  /** Called when reopening after an app switch fails. */
  onError: ((err: unknown) => void) | null = null;

  constructor(private readonly options: CameraOptions = {}, video?: HTMLVideoElement) {
    this.video = video ?? document.createElement('video');
    // Both are required for inline camera playback on iPhone.
    this.video.muted = true;
    this.video.playsInline = true;
    this.video.setAttribute('playsinline', '');
  }

  async start(): Promise<void> {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Camera not available: needs HTTPS and a browser with camera access.');
    }
    this.running = true;
    document.addEventListener('visibilitychange', this.onVisibility);
    window.addEventListener('pagehide', this.onPageHide);
    await this.open();
  }

  stop(): void {
    this.running = false;
    document.removeEventListener('visibilitychange', this.onVisibility);
    window.removeEventListener('pagehide', this.onPageHide);
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.video.srcObject = null;
  }

  /** Settings the phone actually delivered (null before start). */
  settings(): MediaTrackSettings | null {
    return this.stream?.getVideoTracks()[0]?.getSettings() ?? null;
  }

  private isLive(): boolean {
    return !!this.stream && this.stream.getVideoTracks().some((t) => t.readyState === 'live');
  }

  private async open(): Promise<void> {
    this.stream?.getTracks().forEach((t) => t.stop());
    // 4:3 like the phone's photo camera: the whole sensor. A 16:9 request (1280x720 until 2026-12-09) gets the
    // sensor with its sides cut off, which looks zoomed in next to the photo camera (founder).
    const { facingMode = 'environment', width = 1280, height = 960 } = this.options;
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: facingMode }, width: { ideal: width }, height: { ideal: height } },
    });
    this.video.srcObject = this.stream;
    await this.video.play();
  }
}
