import { Redirect } from 'expo-router';

/** Unknown or no-longer-valid deep links land on the app's start screen instead of a dev error page. */
export default function NotFound() {
  return <Redirect href="/" />;
}
