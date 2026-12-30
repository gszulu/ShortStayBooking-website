import { getDownloadURL, getStorage, ref, uploadBytes } from 'firebase/storage';
import { app } from './firebase';

const storage = getStorage(app);
// Fail within a minute instead of the SDK's ten, so hosts see an error they can act on.
storage.maxUploadRetryTime = 60_000;
storage.maxOperationRetryTime = 60_000;

/** Uploads one listing photo and returns its public https address. */
export async function uploadListingPhoto(uid: string, photoId: string, photo: Blob): Promise<string> {
  const photoRef = ref(storage, `listing-photos/${uid}/${photoId}.jpg`);
  await uploadBytes(photoRef, photo, { contentType: 'image/jpeg' });
  return getDownloadURL(photoRef);
}
