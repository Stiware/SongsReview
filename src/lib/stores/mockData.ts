export interface Song {
  id: number;
  title: string;
  artist: string;
  artistSlug: string;
  album: string;
  albumSlug: string;
  coverUrl: string;
  duration: string;
  rating: number;
  reviewCount: number;
  createdAt: Date;
  genre: string;
}

export interface Artist {
  id: number;
  name: string;
  slug: string;
  imageUrl: string;
  /** Wikimedia Commons file page of the photo, for the credit link. */
  imageCredit?: string;
  genre: string;
  songCount: number;
  albumCount: number;
  bio: string;
}

export interface Album {
  id: number;
  title: string;
  slug: string;
  artist: string;
  artistSlug: string;
  coverUrl: string;
  year: number;
  songCount: number;
  genre: string;
}

function hoursAgo(h: number): Date {
  const d = new Date();
  d.setHours(d.getHours() - h);
  return d;
}

function daysAgo(d: number): Date {
  const date = new Date();
  date.setDate(date.getDate() - d);
  return date;
}

export const songs: Song[] = [
  { id: 1, title: "Blinding Lights", artist: "The Weeknd", artistSlug: "the-weeknd", album: "After Hours", albumSlug: "after-hours", coverUrl: "https://coverartarchive.org/release-group/78570bea-2a26-467c-a3db-c52723ceb394/front-500", duration: "3:20", rating: 4.8, reviewCount: 1243, createdAt: hoursAgo(2), genre: "Pop" },
  { id: 2, title: "Bohemian Rhapsody", artist: "Queen", artistSlug: "queen", album: "A Night at the Opera", albumSlug: "a-night-at-the-opera", coverUrl: "https://coverartarchive.org/release-group/6b47c9a0-b9e1-3df9-a5e8-50a6ce0dbdbd/front-500", duration: "5:55", rating: 4.9, reviewCount: 2891, createdAt: hoursAgo(5), genre: "Rock" },
  { id: 3, title: "Stairway to Heaven", artist: "Led Zeppelin", artistSlug: "led-zeppelin", album: "Led Zeppelin IV", albumSlug: "led-zeppelin-iv", coverUrl: "https://coverartarchive.org/release-group/2e61da88-39e9-3473-81d2-c964cb394952/front-500", duration: "8:02", rating: 4.9, reviewCount: 2156, createdAt: hoursAgo(8), genre: "Rock" },
  { id: 4, title: "Hotel California", artist: "Eagles", artistSlug: "eagles", album: "Hotel California", albumSlug: "hotel-california", coverUrl: "https://coverartarchive.org/release-group/836f349a-0434-3e8b-a0bc-261f77a9f99c/front-500", duration: "6:30", rating: 4.7, reviewCount: 1876, createdAt: hoursAgo(12), genre: "Rock" },
  { id: 5, title: "Lose Yourself", artist: "Eminem", artistSlug: "eminem", album: "8 Mile Soundtrack", albumSlug: "8-mile-soundtrack", coverUrl: "https://coverartarchive.org/release-group/33d67f25-ee34-3bb9-86d6-c23abd5d9550/front-500", duration: "5:26", rating: 4.8, reviewCount: 1654, createdAt: hoursAgo(18), genre: "Hip Hop" },
  { id: 6, title: "Smells Like Teen Spirit", artist: "Nirvana", artistSlug: "nirvana", album: "Nevermind", albumSlug: "nevermind", coverUrl: "https://coverartarchive.org/release-group/1b022e01-4da6-387b-8658-8678046e4cef/front-500", duration: "5:01", rating: 4.8, reviewCount: 2101, createdAt: daysAgo(1), genre: "Grunge" },
  { id: 7, title: "Imagine", artist: "John Lennon", artistSlug: "john-lennon", album: "Imagine", albumSlug: "imagine", coverUrl: "https://coverartarchive.org/release-group/f242f304-0f1f-33a5-81a2-7a965b30e3b5/front-500", duration: "3:04", rating: 4.9, reviewCount: 2345, createdAt: daysAgo(1), genre: "Rock" },
  { id: 8, title: "Billie Jean", artist: "Michael Jackson", artistSlug: "michael-jackson", album: "Thriller", albumSlug: "thriller", coverUrl: "https://coverartarchive.org/release-group/f32fab67-77dd-3937-addc-9062e28e4c37/front-500", duration: "4:54", rating: 4.8, reviewCount: 1987, createdAt: daysAgo(2), genre: "Pop" },
  { id: 9, title: "Yesterday", artist: "The Beatles", artistSlug: "the-beatles", album: "Help!", albumSlug: "help", coverUrl: "https://coverartarchive.org/release-group/0d44e1cb-c6e0-3453-8b68-4d2082f05421/front-500", duration: "2:05", rating: 4.9, reviewCount: 2678, createdAt: daysAgo(2), genre: "Rock" },
  { id: 10, title: "Rolling in the Deep", artist: "Adele", artistSlug: "adele", album: "21", albumSlug: "21", coverUrl: "https://coverartarchive.org/release-group/e4174758-d333-4a8e-a31f-dd0edd51518e/front-500", duration: "3:48", rating: 4.7, reviewCount: 1543, createdAt: daysAgo(3), genre: "Pop" },
  { id: 11, title: "Paint It Black", artist: "The Rolling Stones", artistSlug: "the-rolling-stones", album: "Aftermath", albumSlug: "aftermath", coverUrl: "https://coverartarchive.org/release-group/26987c39-5914-483b-a897-d43ce6aad9b1/front-500", duration: "3:22", rating: 4.7, reviewCount: 1432, createdAt: daysAgo(3), genre: "Rock" },
  { id: 12, title: "Purple Rain", artist: "Prince", artistSlug: "prince", album: "Purple Rain", albumSlug: "purple-rain", coverUrl: "https://coverartarchive.org/release-group/b93a7c47-a6d4-33f2-9034-53fdd991f4ba/front-500", duration: "8:40", rating: 4.8, reviewCount: 1765, createdAt: daysAgo(4), genre: "Funk" },
];

export const artists: Artist[] = [
  { id: 1, name: "The Weeknd", slug: "the-weeknd", imageUrl: "https://commons.wikimedia.org/wiki/Special:FilePath/The_Weeknd_Portrait_by_Brian_Ziff.jpg?width=500", imageCredit: "https://commons.wikimedia.org/wiki/File:The_Weeknd_Portrait_by_Brian_Ziff.jpg", genre: "Pop", songCount: 85, albumCount: 5, bio: "Canadian singer-songwriter known for his eclectic musical style." },
  { id: 2, name: "Queen", slug: "queen", imageUrl: "https://commons.wikimedia.org/wiki/Special:FilePath/Queen_A_Night_At_The_Opera_%281975_Elektra_publicity_photo_02%29.jpg?width=500", imageCredit: "https://commons.wikimedia.org/wiki/File:Queen_A_Night_At_The_Opera_%281975_Elektra_publicity_photo_02%29.jpg", genre: "Rock", songCount: 180, albumCount: 15, bio: "British rock band formed in 1970, one of the best-selling music artists." },
  { id: 3, name: "Led Zeppelin", slug: "led-zeppelin", imageUrl: "https://commons.wikimedia.org/wiki/Special:FilePath/LedZeppelinmontage.jpg?width=500", imageCredit: "https://commons.wikimedia.org/wiki/File:LedZeppelinmontage.jpg", genre: "Rock", songCount: 92, albumCount: 9, bio: "English rock band formed in 1968, pioneers of hard rock and heavy metal." },
  { id: 4, name: "Eagles", slug: "eagles", imageUrl: "https://commons.wikimedia.org/wiki/Special:FilePath/Eagles.jpg?width=500", imageCredit: "https://commons.wikimedia.org/wiki/File:Eagles.jpg", genre: "Rock", songCount: 65, albumCount: 7, bio: "American rock band formed in 1971, known for their harmonies and country-rock sound." },
  { id: 5, name: "Eminem", slug: "eminem", imageUrl: "https://commons.wikimedia.org/wiki/Special:FilePath/Eminem_DJ_Hero.jpg?width=500", imageCredit: "https://commons.wikimedia.org/wiki/File:Eminem_DJ_Hero.jpg", genre: "Hip Hop", songCount: 210, albumCount: 11, bio: "American rapper considered one of the greatest of all time." },
  { id: 6, name: "Nirvana", slug: "nirvana", imageUrl: "https://commons.wikimedia.org/wiki/Special:FilePath/Nirvana_around_1992.jpg?width=500", imageCredit: "https://commons.wikimedia.org/wiki/File:Nirvana_around_1992.jpg", genre: "Grunge", songCount: 52, albumCount: 3, bio: "American rock band formed in 1987, credited with bringing grunge to the mainstream." },
  { id: 7, name: "Michael Jackson", slug: "michael-jackson", imageUrl: "https://commons.wikimedia.org/wiki/Special:FilePath/Michael_Jackson_1983_%283x4_cropped%29_%28contrast%29.jpg?width=500", imageCredit: "https://commons.wikimedia.org/wiki/File:Michael_Jackson_1983_%283x4_cropped%29_%28contrast%29.jpg", genre: "Pop", songCount: 120, albumCount: 10, bio: "American singer known as the King of Pop, one of the best-selling artists ever." },
  { id: 8, name: "Adele", slug: "adele", imageUrl: "https://commons.wikimedia.org/wiki/Special:FilePath/Adele_2016.jpg?width=500", imageCredit: "https://commons.wikimedia.org/wiki/File:Adele_2016.jpg", genre: "Pop", songCount: 35, albumCount: 4, bio: "English singer-songwriter known for her powerful voice and emotional ballads." },
];

export const albums: Album[] = [
  { id: 1, title: "After Hours", slug: "after-hours", artist: "The Weeknd", artistSlug: "the-weeknd", coverUrl: "https://coverartarchive.org/release-group/78570bea-2a26-467c-a3db-c52723ceb394/front-500", year: 2020, songCount: 14, genre: "Pop" },
  { id: 2, title: "A Night at the Opera", slug: "a-night-at-the-opera", artist: "Queen", artistSlug: "queen", coverUrl: "https://coverartarchive.org/release-group/6b47c9a0-b9e1-3df9-a5e8-50a6ce0dbdbd/front-500", year: 1975, songCount: 12, genre: "Rock" },
  { id: 3, title: "Led Zeppelin IV", slug: "led-zeppelin-iv", artist: "Led Zeppelin", artistSlug: "led-zeppelin", coverUrl: "https://coverartarchive.org/release-group/2e61da88-39e9-3473-81d2-c964cb394952/front-500", year: 1971, songCount: 8, genre: "Rock" },
  { id: 4, title: "Hotel California", slug: "hotel-california", artist: "Eagles", artistSlug: "eagles", coverUrl: "https://coverartarchive.org/release-group/836f349a-0434-3e8b-a0bc-261f77a9f99c/front-500", year: 1976, songCount: 9, genre: "Rock" },
  { id: 5, title: "Nevermind", slug: "nevermind", artist: "Nirvana", artistSlug: "nirvana", coverUrl: "https://coverartarchive.org/release-group/1b022e01-4da6-387b-8658-8678046e4cef/front-500", year: 1991, songCount: 12, genre: "Grunge" },
  { id: 6, title: "Thriller", slug: "thriller", artist: "Michael Jackson", artistSlug: "michael-jackson", coverUrl: "https://coverartarchive.org/release-group/f32fab67-77dd-3937-addc-9062e28e4c37/front-500", year: 1982, songCount: 9, genre: "Pop" },
  { id: 7, title: "21", slug: "21", artist: "Adele", artistSlug: "adele", coverUrl: "https://coverartarchive.org/release-group/e4174758-d333-4a8e-a31f-dd0edd51518e/front-500", year: 2011, songCount: 11, genre: "Pop" },
  { id: 8, title: "Purple Rain", slug: "purple-rain", artist: "Prince", artistSlug: "prince", coverUrl: "https://coverartarchive.org/release-group/b93a7c47-a6d4-33f2-9034-53fdd991f4ba/front-500", year: 1984, songCount: 9, genre: "Funk" },
];

export interface Review {
  id: number;
  /** Id of a song in `songs`. */
  songId: number;
  author: string;
  /** 1 to 5 stars. */
  rating: number;
  text: string;
  createdAt: Date;
}

// Sample reviews for the home pages until T5 (S16e), newest first.
export const reviews: Review[] = [
  { id: 1, songId: 1, author: "Marta", rating: 5, text: "That synth line still gets me up on a Monday. Eighties without the dust.", createdAt: hoursAgo(2) },
  { id: 2, songId: 2, author: "Iván", rating: 5, text: "Six minutes, four songs in one, and nobody has ever asked for a shorter version.", createdAt: hoursAgo(5) },
  { id: 3, songId: 4, author: "Lucía", rating: 4, text: "The guitar duel at the end is worth the whole trip. The verses I skip more often now.", createdAt: hoursAgo(12) },
  { id: 4, songId: 5, author: "Diego", rating: 5, text: "I play it before every exam. It has not failed me yet.", createdAt: hoursAgo(18) },
  { id: 5, songId: 9, author: "Sofía", rating: 4, text: "Two minutes, one guitar and a string quartet. Nothing left to take out.", createdAt: daysAgo(2) },
  { id: 6, songId: 10, author: "Tomás", rating: 3, text: "Huge voice, but radio wore it out for me. The album cuts have aged better.", createdAt: daysAgo(3) },
];

export function getRelativeTime(date: Date): string {
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return "just now";
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  return `${diffDays}d ago`;
}
