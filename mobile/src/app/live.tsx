import { Redirect } from 'expo-router';
import { useEffect } from 'react';

import { playLive } from '@/audio/engine';
import { usePlayer } from '@/audio/store';

/** Target of nostos://live links (push "live now" alerts): start the stream and open the player. */
export default function LiveLink() {
  useEffect(() => {
    if (usePlayer.getState().current?.kind !== 'live') void playLive();
  }, []);
  return <Redirect href="/player" />;
}
