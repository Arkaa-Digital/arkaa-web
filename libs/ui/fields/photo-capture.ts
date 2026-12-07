import {
  ChangeDetectionStrategy,
  Component,
  effect,
  type ElementRef,
  forwardRef,
  input,
  type OnDestroy,
  signal,
  viewChild,
} from '@angular/core';
import {
  type AbstractControl,
  type ControlValueAccessor,
  NG_VALIDATORS,
  NG_VALUE_ACCESSOR,
  type ValidationErrors,
  type Validator,
} from '@angular/forms';

const MAX_BYTES = 200 * 1024;
const SIDE = 480;

/** Crops the centre square and encodes JPEG, lowering quality until it fits 200 KB. */
async function squareJpeg(
  source: CanvasImageSource,
  width: number,
  height: number,
): Promise<File | null> {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIDE;
  const side = Math.min(width, height);
  canvas
    .getContext('2d')
    ?.drawImage(source, (width - side) / 2, (height - side) / 2, side, side, 0, 0, SIDE, SIDE);
  for (let quality = 0.9; quality >= 0.4; quality -= 0.1) {
    const blob = await new Promise<Blob | null>((done) =>
      canvas.toBlob(done, 'image/jpeg', quality),
    );
    if (blob && blob.size <= MAX_BYTES)
      return new File([blob], 'photo.jpg', { type: 'image/jpeg' });
  }
  return null;
}

/** Patient photo from the camera or a JPEG upload: square, JPEG, at most 200 KB. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-photo-capture',
  providers: [
    { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => PhotoCapture), multi: true },
    { provide: NG_VALIDATORS, useExisting: forwardRef(() => PhotoCapture), multi: true },
  ],
  template: `
    <fieldset class="grid gap-2" [disabled]="disabled()">
      <legend class="text-caption font-medium">
        {{ label() }}
        @if (required()) {
          <span aria-hidden="true" class="text-error">*</span>
        }
      </legend>
      @if (streaming()) {
        <video
          #video
          class="size-60 rounded border border-border object-cover"
          autoplay
          playsinline
          muted
          aria-label="Camera preview"
        ></video>
        <div class="flex gap-2">
          <button type="button" class="min-h-10 px-3 text-primary" (click)="capture()">
            Capture
          </button>
          <button type="button" class="min-h-10 px-3" (click)="stop()">Cancel</button>
        </div>
      } @else {
        @if (preview()) {
          <img [src]="preview()" alt="Patient photo" class="size-40 rounded border border-border" />
        }
        <div class="flex flex-wrap gap-2">
          <button type="button" class="min-h-10 px-3 text-primary" (click)="start()">
            Use camera
          </button>
          <label class="flex min-h-10 cursor-pointer items-center px-3 text-primary">
            Upload photo
            <input
              type="file"
              accept="image/jpeg"
              class="sr-only"
              (change)="upload($any($event.target))"
            />
          </label>
          @if (preview()) {
            <button type="button" class="min-h-10 px-3 text-error" (click)="set(null)">
              Remove photo
            </button>
          }
        </div>
      }
      @if (error()) {
        <p role="alert" class="text-caption text-error">{{ error() }}</p>
      }
    </fieldset>
  `,
})
export class PhotoCapture implements ControlValueAccessor, Validator, OnDestroy {
  readonly label = input('Patient photo');
  readonly required = input(false);

  protected readonly video = viewChild<ElementRef<HTMLVideoElement>>('video');
  protected readonly streaming = signal(false);
  protected readonly preview = signal<string | null>(null);
  protected readonly error = signal('');
  protected readonly disabled = signal(false);
  private stream: MediaStream | null = null;
  private onChange: (file: File | null) => void = () => undefined;
  private onTouched: () => void = () => undefined;

  constructor() {
    effect(() => {
      const video = this.video()?.nativeElement;
      if (video && this.streaming()) video.srcObject = this.stream;
    });
  }

  protected async start() {
    this.error.set('');
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ video: true });
      this.streaming.set(true);
    } catch {
      this.error.set('Camera not available. Upload a photo instead.');
    }
  }

  protected async capture() {
    const video = this.video()?.nativeElement;
    if (!video?.videoWidth) return;
    const file = await squareJpeg(video, video.videoWidth, video.videoHeight);
    this.stop();
    this.finish(file);
  }

  protected async upload(element: HTMLInputElement) {
    const file = element.files?.[0];
    element.value = '';
    if (!file) return;
    if (file.type !== 'image/jpeg') return this.error.set('Upload a JPEG photo');
    const image = await createImageBitmap(file);
    this.finish(await squareJpeg(image, image.width, image.height));
    image.close();
  }

  protected stop() {
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;
    this.streaming.set(false);
  }

  private finish(file: File | null) {
    if (!file) return this.error.set('Photo could not be reduced to 200 KB');
    this.error.set('');
    this.set(file);
    this.onTouched();
  }

  protected set(file: File | null) {
    const old = this.preview();
    if (old) URL.revokeObjectURL(old);
    this.preview.set(file ? URL.createObjectURL(file) : null);
    this.onChange(file);
  }

  ngOnDestroy(): void {
    this.stop();
    const old = this.preview();
    if (old) URL.revokeObjectURL(old);
  }
  writeValue(file: File | null): void {
    const old = this.preview();
    if (old) URL.revokeObjectURL(old);
    this.preview.set(file ? URL.createObjectURL(file) : null);
  }
  registerOnChange(fn: (file: File | null) => void): void {
    this.onChange = fn;
  }
  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }
  setDisabledState(disabled: boolean): void {
    this.disabled.set(disabled);
  }
  validate(control: AbstractControl<File | null>): ValidationErrors | null {
    return this.required() && !control.value ? { required: true } : null;
  }
}
