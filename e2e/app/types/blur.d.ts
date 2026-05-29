// The library is consumed from the repo source via a metro alias + the CLI
// `react-native.config.js` override (it is NOT installed into node_modules, so
// its published types aren't on disk for this app). This ambient declaration
// mirrors the Android surface of `@react-native-community/blur` so the app's
// own `tsc --noEmit` stays self-contained. The library itself is type-checked
// separately by the repo's `yarn typescript`.
declare module '@react-native-community/blur' {
  import type {ComponentType} from 'react';
  import type {ViewProps} from 'react-native';

  export type BlurViewProps = ViewProps & {
    blurAmount?: number;
    blurType?: 'dark' | 'light' | 'xlight';
    blurRadius?: number;
    downsampleFactor?: number;
    overlayColor?: string;
    enabled?: boolean;
    autoUpdate?: boolean;
  };

  export const BlurView: ComponentType<BlurViewProps>;
  export const VibrancyView: ComponentType<ViewProps>;
}
