// Background tasks must be defined in global scope before anything else runs:
// Android/iOS can wake the JS runtime headless (no UI, no routes) just to deliver
// location updates, and Expo Router loads route modules lazily.
import './src/features/location/engine/background-task';
import 'expo-router/entry';
