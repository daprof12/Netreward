import { requireOptionalNativeModule } from 'expo';

export interface DataMeter {
  start(owner: string): void;
  stop(): void;
  /** JSON list of { s, e, wu, wd, cu, cd }: see Meter.kt */
  read(owner: string): string;
  drop(until: number): void;
  carrier(): string;
}

/** Only on Android, and only in builds that contain it. */
export default requireOptionalNativeModule<DataMeter>('DataMeter');
