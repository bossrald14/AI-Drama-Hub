import { useEffect, useMemo, useState } from 'react'
import './App.css'

type Drama = {
  id: string
  title: string
  genre: string
  description: string
  mood: string
  color: string
  accent: string
  query: string
}

type YouTubeVideo = {
  id: string
  title: string
  description: string
  channel: string
  publishedAt: string
  thumbnail: string
  durationSeconds?: number
  durationLabel?: string
}

type YouTubeVideoDetailsResponse = {
  items?: Array<{ id?: string; contentDetails?: { duration?: string } }>
  error?: { message?: string; errors?: Array<{ reason?: string }> }
}

type YouTubeSearchResponse = {
  items?: Array<{
    id?: { videoId?: string }
    snippet?: {
      title?: string
      description?: string
      channelTitle?: string
      publishedAt?: string
      thumbnails?: {
        high?: { url?: string }
        medium?: { url?: string }
        default?: { url?: string }
      }
    }
  }>
  error?: { message?: string; errors?: Array<{ reason?: string }> }
}

type YouTubePlaylist = {
  id: string
  title: string
  description: string
  channel: string
  thumbnail: string
  itemCount?: number
}

type YouTubePlaylistDetailsResponse = {
  items?: Array<{ id?: string; contentDetails?: { itemCount?: number } }>
  error?: { message?: string; errors?: Array<{ reason?: string }> }
}

type YouTubePlaylistSearchResponse = {
  items?: Array<{
    id?: { playlistId?: string }
    snippet?: {
      title?: string
      description?: string
      channelTitle?: string
      thumbnails?: {
        high?: { url?: string }
        medium?: { url?: string }
        default?: { url?: string }
      }
    }
  }>
  error?: { message?: string; errors?: Array<{ reason?: string }> }
}

type YouTubePlaylistItemsResponse = {
  items?: Array<{
    snippet?: {
      title?: string
      description?: string
      channelTitle?: string
      publishedAt?: string
      resourceId?: { videoId?: string }
      thumbnails?: {
        high?: { url?: string }
        medium?: { url?: string }
        default?: { url?: string }
      }
    }
  }>
  nextPageToken?: string
  error?: { message?: string; errors?: Array<{ reason?: string }> }
}

const dramas: Drama[] = [
  { id: 'secret-heir', title: 'The Secret Heir', genre: 'Billionaire', description: 'A hidden identity, an unexpected inheritance, and a family full of secrets.', mood: 'Hidden identity', color: 'poster-violet', accent: '✦', query: 'AI short drama secret heir billionaire full episodes' },
  { id: 'wedding-revenge', title: 'Revenge at the Altar', genre: 'Revenge', description: 'A second chance turns into a plan to expose everyone who betrayed her.', mood: 'Second chance', color: 'poster-red', accent: '♛', query: 'AI short drama wedding revenge full episodes' },
  { id: 'moonbound', title: 'Moonbound Hearts', genre: 'Fantasy', description: 'A mysterious bond connects two strangers beneath an impossible moon.', mood: 'Fated bond', color: 'poster-blue', accent: '☾', query: 'AI fantasy short drama werewolf romance full episodes' },
  { id: 'mafia-promise', title: 'The Mafia’s Promise', genre: 'Mafia', description: 'A dangerous deal becomes complicated when unexpected feelings enter.', mood: 'Forbidden romance', color: 'poster-gold', accent: '♠', query: 'AI mafia romance mini drama full episodes' },
  { id: 'love-contract', title: 'A Contract of Love', genre: 'Romance', description: 'A pretend relationship starts to feel a little too real.', mood: 'Fake relationship', color: 'poster-pink', accent: '♡', query: 'AI romance short drama contract marriage full episodes' },
  { id: 'time-rewind', title: 'One More Tomorrow', genre: 'Fantasy', description: 'One mysterious clock gives a woman the chance to rewrite her story.', mood: 'Time travel', color: 'poster-teal', accent: '⌛', query: 'AI time travel mini drama full episodes' },
]

const categories = ['All', 'Romance', 'Revenge', 'Billionaire', 'Mafia', 'Fantasy']
const STORAGE_KEY = 'ai-drama-hub-favorites-v1'
const HISTORY_KEY = 'ai-drama-hub-history-v1'
const YOUTUBE_KEY = 'ai-drama-hub-youtube-api-key-v1'
const AI_FOCUS_KEY = 'ai-drama-hub-ai-focus-v1'
const FULL_LENGTH_FOCUS_KEY = 'ai-drama-hub-full-length-focus-v1'
const VIDEO_DURATION_FILTER_KEY = 'ai-drama-hub-video-duration-filter-v1'

function readStorage<T,>(key: string, fallback: T): T {
  try {
    const value = localStorage.getItem(key)
    return value ? (JSON.parse(value) as T) : fallback
  } catch {
    return fallback
  }
}

function getYouTubeErrorMessage(data: { error?: { message?: string; errors?: Array<{ reason?: string }> } }, status: number): string {
  const reason = data.error?.errors?.[0]?.reason ?? ''
  if (reason === 'keyInvalid' || reason === 'invalid') return 'That API key was not accepted. Check that you copied the complete key.'
  if (reason === 'quotaExceeded' || reason === 'dailyLimitExceeded') return 'The YouTube API daily search quota has been reached. Try again after the quota resets.'
  if (reason === 'accessNotConfigured') return 'The YouTube Data API v3 is not enabled for this Google Cloud project.'
  if (status === 403) return data.error?.message ?? 'Google rejected the request. Check your API key restrictions and YouTube Data API settings.'
  if (status === 400) return data.error?.message ?? 'The search request was not accepted. Check the query and API key.'
  return data.error?.message ?? `YouTube search failed (HTTP ${status}). Please try again.`
}

function parseYouTubeDuration(value: string): number | undefined {
  const match = value.match(/^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/)
  if (!match) return undefined
  const days = Number(match[1] ?? 0)
  const hours = Number(match[2] ?? 0)
  const minutes = Number(match[3] ?? 0)
  const seconds = Number(match[4] ?? 0)
  const total = days * 86400 + hours * 3600 + minutes * 60 + seconds
  return total > 0 ? total : undefined
}

function formatVideoDuration(totalSeconds?: number): string {
  if (!totalSeconds || totalSeconds <= 0) return 'Length unavailable'
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
    : `${minutes}:${String(seconds).padStart(2, '0')}`
}

function getVideoQualityScore(video: YouTubeVideo, query: string): number {
  const title = video.title.toLowerCase()
  const text = `${video.title} ${video.description}`.toLowerCase()
  const positiveSignals: Array<[RegExp, number]> = [
    [/\b(full movie|full drama|complete movie|complete drama)\b/i, 9],
    [/\b(full story|complete story|whole movie|full version)\b/i, 8],
    [/\b(all episodes|full episodes|entire movie|entire story)\b/i, 7],
    [/\b(mini drama|short drama|ai drama)\b/i, 3],
  ]
  const negativeSignals: Array<[RegExp, number]> = [
    [/\b(official )?trailer\b/i, -16],
    [/\b(teaser|preview|promo)\b/i, -12],
    [/\b(clip|shorts|short video)\b/i, -9],
    [/\b(recap|reaction|review|explained|behind the scenes)\b/i, -7],
  ]
  let score = 0
  for (const [pattern, weight] of positiveSignals) if (pattern.test(text)) score += weight
  for (const [pattern, weight] of negativeSignals) if (pattern.test(title)) score += weight
  if (video.durationSeconds !== undefined) {
    if (video.durationSeconds >= 20 * 60) score += 8
    else if (video.durationSeconds >= 10 * 60) score += 4
    else if (video.durationSeconds >= 4 * 60) score += 1
    else score -= 8
  }
  const ignored = new Set(['the', 'and', 'for', 'with', 'from', 'full', 'movie', 'drama', 'mini', 'short', 'episodes', 'episode', 'watch', 'ai'])
  const queryTerms = query.toLowerCase().split(/[^a-z0-9]+/).filter((term) => term.length > 2 && !ignored.has(term))
  for (const term of queryTerms) {
    if (title.includes(term)) score += 3
    else if (video.description.toLowerCase().includes(term)) score += 1
  }
  return score
}

function getDurationCategory(durationSeconds?: number): string {
  if (durationSeconds === undefined) return 'Length unavailable'
  if (durationSeconds >= 20 * 60) return 'Long-form video'
  if (durationSeconds >= 4 * 60) return 'Mid-length video'
  return 'Short video'
}

function App() {
  const [activeCategory, setActiveCategory] = useState('All')
  const [activePage, setActivePage] = useState<'home' | 'discover' | 'my-list'>('home')
  const [searchText, setSearchText] = useState('')
  const [submittedSearch, setSubmittedSearch] = useState('')
  const [favorites, setFavorites] = useState<string[]>(() => readStorage(STORAGE_KEY, []))
  const [history, setHistory] = useState<string[]>(() => readStorage(HISTORY_KEY, []))
  const [apiKey, setApiKey] = useState(() => readStorage(YOUTUBE_KEY, ''))
  const [apiKeyDraft, setApiKeyDraft] = useState(() => readStorage(YOUTUBE_KEY, ''))
  const [showApiSetup, setShowApiSetup] = useState(() => !readStorage(YOUTUBE_KEY, ''))
  const [aiFocus, setAiFocus] = useState(() => readStorage(AI_FOCUS_KEY, true))
  const [prioritizeFullLength, setPrioritizeFullLength] = useState(() => readStorage(FULL_LENGTH_FOCUS_KEY, true))
  const [durationFilter, setDurationFilter] = useState(() => readStorage<'any' | 'long' | 'medium' | 'short'>(VIDEO_DURATION_FILTER_KEY, 'any'))
  const [videos, setVideos] = useState<YouTubeVideo[]>([])
  const [isSearching, setIsSearching] = useState(false)
  const [searchError, setSearchError] = useState('')
  const [playlists, setPlaylists] = useState<YouTubePlaylist[]>([])
  const [playlistSearchStarted, setPlaylistSearchStarted] = useState(false)
  const [isSearchingPlaylists, setIsSearchingPlaylists] = useState(false)
  const [playlistError, setPlaylistError] = useState('')
  const [playlistNotice, setPlaylistNotice] = useState('')
  const [episodeSearchStarted, setEpisodeSearchStarted] = useState(false)
  const [isSearchingEpisodeVideos, setIsSearchingEpisodeVideos] = useState(false)
  const [episodeVideoError, setEpisodeVideoError] = useState('')
  const [episodeVideos, setEpisodeVideos] = useState<YouTubeVideo[]>([])
  const [selectedPlaylist, setSelectedPlaylist] = useState<YouTubePlaylist | null>(null)
  const [playlistEpisodes, setPlaylistEpisodes] = useState<YouTubeVideo[]>([])
  const [playlistPageToken, setPlaylistPageToken] = useState('')
  const [isLoadingPlaylist, setIsLoadingPlaylist] = useState(false)
  const [isLoadingMoreEpisodes, setIsLoadingMoreEpisodes] = useState(false)
  const [selectedVideo, setSelectedVideo] = useState<YouTubeVideo | null>(null)

  useEffect(() => localStorage.setItem(STORAGE_KEY, JSON.stringify(favorites)), [favorites])
  useEffect(() => localStorage.setItem(HISTORY_KEY, JSON.stringify(history)), [history])
  useEffect(() => localStorage.setItem(YOUTUBE_KEY, JSON.stringify(apiKey)), [apiKey])
  useEffect(() => localStorage.setItem(AI_FOCUS_KEY, JSON.stringify(aiFocus)), [aiFocus])
  useEffect(() => localStorage.setItem(FULL_LENGTH_FOCUS_KEY, JSON.stringify(prioritizeFullLength)), [prioritizeFullLength])
  useEffect(() => localStorage.setItem(VIDEO_DURATION_FILTER_KEY, JSON.stringify(durationFilter)), [durationFilter])

  useEffect(() => {
    if (!selectedVideo) return
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSelectedVideo(null)
    }
    window.addEventListener('keydown', closeOnEscape)
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', closeOnEscape)
      document.body.style.overflow = ''
    }
  }, [selectedVideo])

  const visibleDramas = useMemo(() => {
    if (activePage === 'my-list') return dramas.filter((drama) => favorites.includes(drama.id))
    if (activeCategory === 'All') return dramas
    return dramas.filter((drama) => drama.genre === activeCategory)
  }, [activeCategory, activePage, favorites])

  const searchUrl = (provider: 'youtube' | 'dailymotion', query: string) => {
    const encoded = encodeURIComponent(query)
    return provider === 'youtube'
      ? `https://www.youtube.com/results?search_query=${encoded}`
      : `https://www.dailymotion.com/search/${encoded}`
  }

  const addVideoDurations = async (items: YouTubeVideo[], key: string): Promise<YouTubeVideo[]> => {
    if (items.length === 0) return items
    try {
      // videos.list accepts up to 50 IDs and costs far less quota than another search.list call.
      const params = new URLSearchParams({ part: 'contentDetails', id: items.map((video) => video.id).join(',') })
      const response = await fetch(`https://youtube.googleapis.com/youtube/v3/videos?${params.toString()}`, {
        headers: { 'X-Goog-Api-Key': key },
      })
      if (!response.ok) return items
      const data = await response.json() as YouTubeVideoDetailsResponse
      const durations = new Map((data.items ?? []).flatMap((item) => {
        const seconds = item.contentDetails?.duration ? parseYouTubeDuration(item.contentDetails.duration) : undefined
        return item.id && seconds !== undefined ? [[item.id, seconds] as const] : []
      }))
      return items.map((video) => {
        const durationSeconds = durations.get(video.id)
        return { ...video, durationSeconds, durationLabel: formatVideoDuration(durationSeconds) }
      })
    } catch {
      // Duration lookup is supplementary: keep usable video results if it fails.
      return items
    }
  }

  const searchYouTube = async (query: string, key: string) => {
    const focusedQuery = aiFocus && !/\b(ai|artificial intelligence|mini drama|short drama)\b/i.test(query)
      ? `${query} AI mini drama`
      : query
    const params = new URLSearchParams({
      part: 'snippet',
      type: 'video',
      q: focusedQuery,
      maxResults: '12',
      safeSearch: 'strict',
      videoEmbeddable: 'true',
      order: 'relevance',
      regionCode: 'PH',
      relevanceLanguage: 'en',
    })
    if (durationFilter !== 'any') params.set('videoDuration', durationFilter)

    setIsSearching(true)
    setSearchError('')
    setVideos([])
    try {
      const response = await fetch(`https://youtube.googleapis.com/youtube/v3/search?${params.toString()}`, {
        headers: { 'X-Goog-Api-Key': key },
      })
      const data = await response.json() as YouTubeSearchResponse
      if (!response.ok) throw new Error(getYouTubeErrorMessage(data, response.status))

      const mapped = (data.items ?? []).flatMap((item): YouTubeVideo[] => {
        const id = item.id?.videoId
        const snippet = item.snippet
        if (!id || !snippet) return []
        const thumbnail = snippet.thumbnails?.high?.url ?? snippet.thumbnails?.medium?.url ?? snippet.thumbnails?.default?.url ?? ''
        return [{
          id,
          title: snippet.title ?? 'Untitled video',
          description: snippet.description ?? '',
          channel: snippet.channelTitle ?? 'YouTube creator',
          publishedAt: snippet.publishedAt ?? '',
          thumbnail,
        }]
      })
      const withDurations = await addVideoDurations(mapped, key)
      const rankedVideos = prioritizeFullLength
        ? [...withDurations].sort((a, b) => getVideoQualityScore(b, query) - getVideoQualityScore(a, query))
        : withDurations
      setVideos(rankedVideos)
      if (mapped.length === 0) setSearchError('No embeddable YouTube videos were returned. Try a shorter or different search phrase.')
    } catch (error) {
      setSearchError(error instanceof Error ? error.message : 'An unexpected error occurred while searching YouTube.')
    } finally {
      setIsSearching(false)
    }
  }

  const searchYouTubePlaylists = async (query: string, key: string) => {
    if (!key.trim()) {
      setShowApiSetup(true)
      setPlaylistSearchStarted(true)
      setPlaylistError('Connect your YouTube API key before searching for playlists.')
      return
    }

    const focusedQuery = aiFocus && !/\b(ai|artificial intelligence|mini drama|short drama)\b/i.test(query)
      ? `${query} AI mini drama`
      : query
    // Favor episodic playlist titles and avoid searches dominated by one-video
    // full-drama uploads. The result list is filtered again using playlist itemCount.
    const playlistBaseQuery = focusedQuery
      .replace(/\b(full|complete|compilation)\b/gi, '')
      .replace(/\s+/g, ' ')
      .trim()
    const playlistQuery = /\b(episodes|playlist|series)\b/i.test(playlistBaseQuery)
      ? playlistBaseQuery
      : `${playlistBaseQuery} episodes playlist`
    const params = new URLSearchParams({
      part: 'snippet',
      type: 'playlist',
      q: playlistQuery,
      maxResults: '20',
      safeSearch: 'strict',
      regionCode: 'PH',
      relevanceLanguage: 'en',
    })

    setPlaylistSearchStarted(true)
    setIsSearchingPlaylists(true)
    setPlaylistError('')
    setPlaylists([])
    setSelectedPlaylist(null)
    setPlaylistEpisodes([])
    try {
      const response = await fetch(`https://youtube.googleapis.com/youtube/v3/search?${params.toString()}`, {
        headers: { 'X-Goog-Api-Key': key },
      })
      const data = await response.json() as YouTubePlaylistSearchResponse
      if (!response.ok) throw new Error(getYouTubeErrorMessage(data, response.status))

      const mapped = (data.items ?? []).flatMap((item): YouTubePlaylist[] => {
        const id = item.id?.playlistId
        const snippet = item.snippet
        if (!id || !snippet) return []
        const thumbnail = snippet.thumbnails?.high?.url ?? snippet.thumbnails?.medium?.url ?? snippet.thumbnails?.default?.url ?? ''
        return [{
          id,
          title: snippet.title ?? 'Untitled playlist',
          description: snippet.description ?? '',
          channel: snippet.channelTitle ?? 'YouTube creator',
          thumbnail,
        }]
      })
      // Fetch item counts and strictly keep playlists with at least two videos.
      // One-video full-drama compilations are intentionally excluded from this panel.
      let enrichedPlaylists: YouTubePlaylist[] = []
      if (mapped.length > 0) {
        const detailParams = new URLSearchParams({
          part: 'contentDetails',
          id: mapped.map((playlist) => playlist.id).join(','),
        })
        const detailResponse = await fetch(`https://youtube.googleapis.com/youtube/v3/playlists?${detailParams.toString()}`, {
          headers: { 'X-Goog-Api-Key': key },
        })
        const detailData = await detailResponse.json() as YouTubePlaylistDetailsResponse
        if (!detailResponse.ok) throw new Error(detailData.error?.message ?? 'YouTube returned playlists, but could not verify how many videos each contains. Please try again.')
        const countById = new Map((detailData.items ?? []).map((item) => [item.id ?? '', item.contentDetails?.itemCount]))
        enrichedPlaylists = mapped
          .map((playlist) => ({ ...playlist, itemCount: countById.get(playlist.id) }))
          .filter((playlist) => typeof playlist.itemCount === 'number' && playlist.itemCount >= 2)
      }
      setPlaylists(enrichedPlaylists)
      if (mapped.length === 0) {
        setPlaylistError('No public playlists matched this search. Try the exact drama title or the uploader/channel name.')
      } else if (enrichedPlaylists.length === 0) {
        setPlaylistError('YouTube returned playlists, but none could be confirmed to contain at least 2 videos. Single-video full-drama uploads are hidden here. Try a more exact series title or use “Find separate episode uploads”.')
      }
    } catch (error) {
      setPlaylistError(error instanceof Error ? error.message : 'An unexpected error occurred while searching playlists.')
    } finally {
      setIsSearchingPlaylists(false)
    }
  }

  const searchIndividualEpisodeVideos = async (query: string, key: string) => {
    if (!key.trim()) {
      setShowApiSetup(true)
      setEpisodeSearchStarted(true)
      setEpisodeVideoError('Connect your YouTube API key before searching for individual episode uploads.')
      return
    }

    const focusedQuery = aiFocus && !/\b(ai|artificial intelligence|mini drama|short drama)\b/i.test(query)
      ? `${query} AI mini drama`
      : query
    const params = new URLSearchParams({
      part: 'snippet',
      type: 'video',
      q: `${focusedQuery} episode`,
      maxResults: '20',
      safeSearch: 'strict',
      videoEmbeddable: 'true',
      order: 'relevance',
      regionCode: 'PH',
      relevanceLanguage: 'en',
    })

    setEpisodeSearchStarted(true)
    setIsSearchingEpisodeVideos(true)
    setEpisodeVideoError('')
    setEpisodeVideos([])
    try {
      const response = await fetch(`https://youtube.googleapis.com/youtube/v3/search?${params.toString()}`, {
        headers: { 'X-Goog-Api-Key': key.trim() },
      })
      const data = await response.json() as YouTubeSearchResponse
      if (!response.ok) throw new Error(getYouTubeErrorMessage(data, response.status))

      const mapped = (data.items ?? []).flatMap((item): YouTubeVideo[] => {
        const id = item.id?.videoId
        const snippet = item.snippet
        if (!id || !snippet) return []
        const thumbnail = snippet.thumbnails?.high?.url ?? snippet.thumbnails?.medium?.url ?? snippet.thumbnails?.default?.url ?? ''
        return [{
          id,
          title: snippet.title ?? 'Untitled episode upload',
          description: snippet.description ?? '',
          channel: snippet.channelTitle ?? 'YouTube creator',
          publishedAt: snippet.publishedAt ?? '',
          thumbnail,
        }]
      })
      const withDurations = await addVideoDurations(mapped, key)
      const rankedVideos = prioritizeFullLength
        ? [...withDurations].sort((a, b) => getVideoQualityScore(b, query) - getVideoQualityScore(a, query))
        : withDurations
      setEpisodeVideos(rankedVideos)
      if (mapped.length === 0) setEpisodeVideoError('No separate episode uploads matched. Try the exact drama title followed by Episode 1, Ep 1, or Part 1.')
    } catch (error) {
      setEpisodeVideoError(error instanceof Error ? error.message : 'Could not search for individual episode uploads.')
    } finally {
      setIsSearchingEpisodeVideos(false)
    }
  }

  const loadPlaylistEpisodes = async (playlist: YouTubePlaylist, pageToken = '', append = false) => {
    if (!apiKey.trim()) {
      setShowApiSetup(true)
      setPlaylistError('Connect your YouTube API key to load playlist episodes.')
      return
    }

    setSelectedPlaylist(playlist)
    if (!append) setPlaylistNotice('')
    if (append) setIsLoadingMoreEpisodes(true)
    else {
      setIsLoadingPlaylist(true)
      setPlaylistEpisodes([])
      setPlaylistPageToken('')
      setPlaylistError('')
    }

    const params = new URLSearchParams({
      part: 'snippet,contentDetails',
      playlistId: playlist.id,
      maxResults: '50',
    })
    if (pageToken) params.set('pageToken', pageToken)

    try {
      const response = await fetch(`https://youtube.googleapis.com/youtube/v3/playlistItems?${params.toString()}`, {
        headers: { 'X-Goog-Api-Key': apiKey.trim() },
      })
      const data = await response.json() as YouTubePlaylistItemsResponse
      if (!response.ok) throw new Error(getYouTubeErrorMessage(data, response.status))

      const mapped = (data.items ?? []).flatMap((item): YouTubeVideo[] => {
        const snippet = item.snippet
        const id = snippet?.resourceId?.videoId
        if (!snippet || !id) return []
        const thumbnail = snippet.thumbnails?.high?.url ?? snippet.thumbnails?.medium?.url ?? snippet.thumbnails?.default?.url ?? ''
        return [{
          id,
          title: snippet.title ?? 'Untitled episode',
          description: snippet.description ?? '',
          channel: snippet.channelTitle ?? playlist.channel,
          publishedAt: snippet.publishedAt ?? '',
          thumbnail,
        }]
      })
      setPlaylistEpisodes((previous) => append ? [...previous, ...mapped] : mapped)
      setPlaylistPageToken(data.nextPageToken ?? '')
      if (mapped.length === 0 && !append) setPlaylistError('This playlist has no publicly available video entries, or its videos are unavailable.')
      if (!append && mapped.length === 1) setPlaylistNotice('This playlist currently exposes only one available video. It may be a full-drama compilation rather than separate episodes.')
      else if (!append && playlist.itemCount === 1) setPlaylistNotice('YouTube reports that this playlist contains only one video. It is not an episode-by-episode series.')
      else if (!append && mapped.length > 1) setPlaylistNotice('This playlist contains multiple videos. Check the titles and order because the uploader controls the playlist contents.')
    } catch (error) {
      setPlaylistError(error instanceof Error ? error.message : 'Could not load this playlist.')
    } finally {
      setIsLoadingPlaylist(false)
      setIsLoadingMoreEpisodes(false)
    }
  }

  const openSearch = (query: string) => {
    const cleanQuery = query.trim()
    if (!cleanQuery) return
    setSubmittedSearch(cleanQuery)
    setSearchText(cleanQuery)
    setVideos([])
    setSearchError('')
    setPlaylistSearchStarted(false)
    setPlaylists([])
    setPlaylistError('')
    setSelectedPlaylist(null)
    setPlaylistEpisodes([])
    setPlaylistNotice('')
    setEpisodeSearchStarted(false)
    setEpisodeVideos([])
    setEpisodeVideoError('')
    setHistory((previous) => [cleanQuery, ...previous.filter((item) => item !== cleanQuery)].slice(0, 8))
    if (apiKey.trim()) {
      void searchYouTube(cleanQuery, apiKey.trim())
    } else {
      setShowApiSetup(true)
      setSearchError('Connect a YouTube API key to show live video results here. You can still open search results on either platform below.')
    }
  }

  const toggleFavorite = (id: string) => {
    setFavorites((previous) => previous.includes(id) ? previous.filter((item) => item !== id) : [...previous, id])
  }

  const searchAll = () => openSearch(searchText)

  const saveApiKey = () => {
    const cleanKey = apiKeyDraft.trim()
    setApiKey(cleanKey)
    if (cleanKey && submittedSearch) void searchYouTube(submittedSearch, cleanKey)
    if (cleanKey) setShowApiSetup(false)
  }

  const clearApiKey = () => {
    setApiKey('')
    setApiKeyDraft('')
    setVideos([])
    setShowApiSetup(true)
    setSearchError('YouTube API key removed from this browser.')
  }

  const formatDate = (date: string) => {
    if (!date) return ''
    const parsed = new Date(date)
    return Number.isNaN(parsed.getTime()) ? '' : parsed.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="#home" onClick={() => setActivePage('home')} aria-label="AI Drama Hub home">
          <span className="brand-mark">▶</span>
          <span>AI DRAMA<span className="brand-accent"> HUB</span></span>
        </a>
        <nav className="desktop-nav" aria-label="Main navigation">
          <button className={activePage === 'home' ? 'nav-link active' : 'nav-link'} onClick={() => setActivePage('home')}>Home</button>
          <button className={activePage === 'discover' ? 'nav-link active' : 'nav-link'} onClick={() => { setActivePage('discover'); setActiveCategory('All') }}>Discover</button>
          <button className={activePage === 'my-list' ? 'nav-link active' : 'nav-link'} onClick={() => setActivePage('my-list')}>My List <span className="count-pill">{favorites.length}</span></button>
        </nav>
        <div className="topbar-right"><span className="free-indicator"><i /> FREE DISCOVERY</span><div className="avatar">R</div></div>
      </header>

      <main id="home">
        <section className="hero">
          <div className="hero-glow" />
          <div className="hero-copy">
            <div className="eyebrow"><span className="eyebrow-line" /> YOUR NEXT DRAMA OBSESSION</div>
            <h1>Big stories.<br /><span>One destination.</span></h1>
            <p>Discover AI mini dramas across video platforms. Find romance, revenge, fantasy, and more — all from one place.</p>
            <div className="hero-actions">
              <button className="primary-button" onClick={() => { setActivePage('discover'); document.getElementById('discovery')?.scrollIntoView({ behavior: 'smooth' }) }}>Explore dramas <span>→</span></button>
              <button className="secondary-button" onClick={() => setActivePage('my-list')}>♡ My list</button>
            </div>
            <div className="source-note"><span className="source-dot" /> YouTube videos are discovered through its official API; videos play through the platform's embedded player.</div>
          </div>
          <div className="hero-art" aria-label="Featured drama artwork">
            <div className="orbit orbit-one" /><div className="orbit orbit-two" />
            <div className="hero-poster-back">秘密</div>
            <div className="hero-poster-front">
              <div className="poster-spark">✦</div><div className="poster-silhouette silhouette-one" /><div className="poster-silhouette silhouette-two" />
              <div className="poster-caption"><span>AN AI MINI DRAMA</span><strong>THE<br />HIDDEN<br />PROMISE</strong></div>
            </div>
            <div className="floating-tag tag-top">NEW STORIES</div><div className="floating-tag tag-bottom">DRAMA DISCOVERY ✦</div>
          </div>
        </section>

        <section className="search-section" aria-label="Search dramas">
          <div className="section-kicker">FIND YOUR NEXT WATCH</div>
          <div className="search-row">
            <span className="search-icon">⌕</span>
            <input value={searchText} onChange={(event) => setSearchText(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') searchAll() }} placeholder="Search titles, genres, or story ideas..." aria-label="Search titles, genres, or story ideas" />
            <button className="search-button" onClick={searchAll} disabled={isSearching}>{isSearching ? 'Searching…' : 'Search'} <span>→</span></button>
          </div>
          <div className="search-subtext">Live YouTube results, with duration labels and full-story matching prioritized. Dailymotion search is also available.</div>
          <div className="search-tools-row">
            <label className="ai-focus-toggle"><input type="checkbox" checked={aiFocus} onChange={(event) => setAiFocus(event.target.checked)} /> Prioritize AI mini dramas</label>
            <label className="ai-focus-toggle"><input type="checkbox" checked={prioritizeFullLength} onChange={(event) => setPrioritizeFullLength(event.target.checked)} /> Prioritize longer, full-story matches</label>
            <label className="duration-filter-label">Video length
              <select className="duration-filter-select" value={durationFilter} onChange={(event) => setDurationFilter(event.target.value as 'any' | 'long' | 'medium' | 'short')}>
                <option value="any">Any length</option>
                <option value="long">Over 20 minutes</option>
                <option value="medium">4–20 minutes</option>
                <option value="short">Under 4 minutes</option>
              </select>
            </label>
            <button className="api-settings-link" onClick={() => setShowApiSetup((value) => !value)}>{apiKey ? 'YouTube API connected · Settings' : 'Connect YouTube API'}</button>
          </div>

          {showApiSetup && (
            <div className="api-setup-panel">
              <div className="api-setup-copy">
                <strong>Connect YouTube video search</strong>
                <span>Create a free API key in Google Cloud, enable YouTube Data API v3, and paste the key here. The key is saved only in this browser on this device.</span>
              </div>
              <div className="api-help-links">
                <a href="https://console.cloud.google.com/apis/library/youtube.googleapis.com" target="_blank" rel="noreferrer">1. Enable YouTube Data API v3 ↗</a>
                <a href="https://console.cloud.google.com/apis/credentials" target="_blank" rel="noreferrer">2. Create an API key ↗</a>
                <a href="https://developers.google.com/youtube/v3/getting-started" target="_blank" rel="noreferrer">Setup instructions ↗</a>
              </div>
              <div className="api-key-row">
                <input type="password" autoComplete="off" value={apiKeyDraft} onChange={(event) => setApiKeyDraft(event.target.value)} placeholder="Paste your YouTube API key" aria-label="YouTube API key" />
                <button className="search-button" onClick={saveApiKey} disabled={!apiKeyDraft.trim()}>Save key</button>
                {apiKey && <button className="clear-key-button" onClick={clearApiKey}>Remove</button>}
              </div>
              <p className="api-security-note">For safety, restrict the key in Google Cloud to the YouTube Data API and your app's website referrers. Do not share the key publicly. A browser-stored key is not a secret.</p>
            </div>
          )}

          {submittedSearch && (
            <div className="live-results" aria-live="polite">
              <div className="live-results-heading">
                <div><span className="section-kicker">SEARCH RESULTS</span><h3>Results for “{submittedSearch}”</h3></div>
                <button className="close-results" onClick={() => { setSubmittedSearch(''); setVideos([]); setSearchError('') }} aria-label="Clear search results">×</button>
              </div>
              <div className="provider-links">
                <a href={searchUrl('dailymotion', submittedSearch)} target="_blank" rel="noreferrer">Search Dailymotion <span>↗</span></a>
                <a href={searchUrl('youtube', submittedSearch)} target="_blank" rel="noreferrer">Open YouTube search <span>↗</span></a>
                <button className="provider-search-button" onClick={() => void searchYouTubePlaylists(submittedSearch, apiKey.trim())} disabled={isSearchingPlaylists}>
                  {isSearchingPlaylists ? 'Finding playlists…' : 'Find multi-episode playlists'} <span>＋</span>
                </button>
                <button className="provider-search-button episode-search-button" onClick={() => void searchIndividualEpisodeVideos(submittedSearch, apiKey.trim())} disabled={isSearchingEpisodeVideos}>
                  {isSearchingEpisodeVideos ? 'Finding episode uploads…' : 'Find separate episode uploads'} <span>＋</span>
                </button>
              </div>
              {isSearching && <div className="search-status"><span className="loading-spinner" /> Searching YouTube…</div>}
              {searchError && <div className="search-message" role="status">{searchError}</div>}
              {videos.length > 0 && (
                <div className="video-results-grid">
                  {videos.map((video) => (
                    <article className="video-result-card" key={video.id}>
                      <button className="video-thumb-button" onClick={() => setSelectedVideo(video)} aria-label={`Play ${video.title}`}>
                        {video.thumbnail ? <img src={video.thumbnail} alt="" loading="lazy" /> : <span className="video-thumb-fallback">AI DRAMA</span>}
                        <span className="video-thumb-play">▶</span>
                      </button>
                      <div className="video-result-copy">
                        <h4>{video.title}</h4>
                        <p className="video-channel">{video.channel}{video.publishedAt ? ` · ${formatDate(video.publishedAt)}` : ''}</p>
                        <div className="video-metadata-badges"><span className="duration-badge">{video.durationLabel ?? 'Length unavailable'}</span><span className="duration-category">{getDurationCategory(video.durationSeconds)}</span></div>
                        <p className="video-description">{video.description || 'No description provided.'}</p>
                        <div className="video-result-actions">
                          <button onClick={() => setSelectedVideo(video)}>Play here</button>
                          <a href={`https://www.youtube.com/watch?v=${video.id}`} target="_blank" rel="noreferrer">YouTube ↗</a>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
              {episodeSearchStarted && (
                <section className="playlist-discovery-panel individual-episode-panel" aria-live="polite">
                  <div className="playlist-panel-heading">
                    <div><span className="section-kicker">INDIVIDUAL VIDEO SEARCH</span><h3>Possible separate episode uploads</h3></div>
                    <span className="playlist-result-count">{episodeVideos.length ? `${episodeVideos.length} found` : 'Episode videos'}</span>
                  </div>
                  <p className="playlist-help-copy">These are separate video uploads matching your drama search and “episode”. AI Drama Hub cannot guarantee they belong to the same series or are in complete order; check each title and channel.</p>
                  {isSearchingEpisodeVideos && <div className="search-status"><span className="loading-spinner" /> Looking for separate episode videos…</div>}
                  {episodeVideoError && <div className="search-message" role="status">{episodeVideoError}</div>}
                  {episodeVideos.length > 0 && (
                    <div className="video-results-grid">
                      {episodeVideos.map((video) => (
                        <article className="video-result-card" key={video.id}>
                          <button className="video-thumb-button" onClick={() => setSelectedVideo(video)} aria-label={`Play ${video.title}`}>
                            {video.thumbnail ? <img src={video.thumbnail} alt="" loading="lazy" /> : <span className="video-thumb-fallback">EPISODE</span>}
                            <span className="video-thumb-play">▶</span>
                          </button>
                          <div className="video-result-copy">
                            <h4>{video.title}</h4>
                            <p className="video-channel">{video.channel}{video.publishedAt ? ` · ${formatDate(video.publishedAt)}` : ''}</p>
                            <div className="video-metadata-badges"><span className="duration-badge">{video.durationLabel ?? 'Length unavailable'}</span><span className="duration-category">{getDurationCategory(video.durationSeconds)}</span></div>
                            <p className="video-description">{video.description || 'No description provided.'}</p>
                            <div className="video-result-actions">
                              <button onClick={() => setSelectedVideo(video)}>Play here</button>
                              <a href={`https://www.youtube.com/watch?v=${video.id}`} target="_blank" rel="noreferrer">YouTube ↗</a>
                            </div>
                          </div>
                        </article>
                      ))}
                    </div>
                  )}
                </section>
              )}

              {playlistSearchStarted && (
                <section className="playlist-discovery-panel" aria-live="polite">
                  <div className="playlist-panel-heading">
                    <div><span className="section-kicker">SERIES & PLAYLIST FINDER</span><h3>Playlists with 2+ videos</h3></div>
                    <span className="playlist-result-count">{playlists.length ? `${playlists.length} found` : 'YouTube playlists'}</span>
                  </div>
                  <p className="playlist-help-copy">Only playlists confirmed to contain at least 2 videos are shown here. Choose one to inspect its videos in the uploader's order. The uploader controls playlist contents, so completeness is not guaranteed.</p>
                  {isSearchingPlaylists && <div className="search-status"><span className="loading-spinner" /> Looking for public playlists…</div>}
                  {playlistError && <div className="search-message" role="status">{playlistError}</div>}
                  {playlists.length > 0 && (
                    <div className="playlist-results-grid">
                      {playlists.map((playlist) => (
                        <article className="playlist-result-card" key={playlist.id}>
                          <div className="playlist-thumb">
                            {playlist.thumbnail ? <img src={playlist.thumbnail} alt="" loading="lazy" /> : <span>▶ PLAYLIST</span>}
                            <span className="playlist-overlay-label">PLAYLIST</span>
                          </div>
                          <div className="playlist-result-copy">
                            <h4>{playlist.title}</h4>
                            <p>{playlist.channel}</p>
                            <span className="playlist-item-count">{playlist.itemCount === undefined ? 'Video count unavailable' : playlist.itemCount === 1 ? '1 video · single-video playlist' : `${playlist.itemCount} videos in playlist`}</span>
                            <span>{playlist.description || 'No playlist description provided.'}</span>
                            <div className="playlist-result-actions">
                              <button onClick={() => void loadPlaylistEpisodes(playlist)}>View episodes</button>
                              <a href={`https://www.youtube.com/playlist?list=${encodeURIComponent(playlist.id)}`} target="_blank" rel="noreferrer">YouTube ↗</a>
                            </div>
                          </div>
                        </article>
                      ))}
                    </div>
                  )}
                </section>
              )}

              {selectedPlaylist && (
                <section className="episode-list-panel" aria-live="polite">
                  <div className="playlist-panel-heading">
                    <div><span className="section-kicker">EPISODE ORGANIZER</span><h3>{selectedPlaylist.title}</h3><p className="episode-channel">{selectedPlaylist.channel}</p></div>
                    <button className="close-results" onClick={() => { setSelectedPlaylist(null); setPlaylistEpisodes([]); setPlaylistPageToken('') }} aria-label="Close episode list">×</button>
                  </div>
                  <div className="episode-toolbar">
                    <span>{playlistEpisodes.length} episode{playlistEpisodes.length === 1 ? '' : 's'} loaded</span>
                    <a href={`https://www.youtube.com/playlist?list=${encodeURIComponent(selectedPlaylist.id)}`} target="_blank" rel="noreferrer">Open original playlist ↗</a>
                  </div>
                  {playlistNotice && <div className="playlist-notice" role="status">{playlistNotice}</div>}
                  {isLoadingPlaylist && <div className="search-status"><span className="loading-spinner" /> Loading playlist episodes…</div>}
                  {playlistEpisodes.length > 0 && (
                    <div className="episode-list">
                      {playlistEpisodes.map((episode, index) => (
                        <article className="episode-row" key={`${episode.id}-${index}`}>
                          <span className="episode-number">{String(index + 1).padStart(2, '0')}</span>
                          {episode.thumbnail ? <img src={episode.thumbnail} alt="" loading="lazy" /> : <span className="episode-thumb-fallback">▶</span>}
                          <div className="episode-copy"><strong>{episode.title}</strong><span>{episode.channel}{episode.publishedAt ? ` · ${formatDate(episode.publishedAt)}` : ''}</span></div>
                          <button onClick={() => setSelectedVideo(episode)}>Play</button>
                        </article>
                      ))}
                    </div>
                  )}
                  {playlistError && <div className="search-message" role="status">{playlistError}</div>}
                  {playlistPageToken && <button className="load-more-episodes" onClick={() => void loadPlaylistEpisodes(selectedPlaylist, playlistPageToken, true)} disabled={isLoadingMoreEpisodes}>{isLoadingMoreEpisodes ? 'Loading…' : 'Load next 50 episodes'}</button>}
                </section>
              )}
              <p className="results-disclaimer">Search results are supplied by YouTube. Length and title signals help prioritize longer full-story candidates, but cannot prove that a video contains the complete drama. Availability, regional restrictions, and embedding permissions are controlled by each uploader and the original platform.</p>
            </div>
          )}
        </section>

        {activePage !== 'my-list' && (
          <section className="discovery-section" id="discovery">
            <div className="section-heading">
              <div><div className="section-kicker">CURATED SEARCH IDEAS</div><h2>{activePage === 'discover' ? 'Explore every mood' : 'Find your kind of drama'}</h2></div>
              <button className="text-button" onClick={() => { setActivePage('discover'); setActiveCategory('All') }}>View all <span>→</span></button>
            </div>
            <div className="category-row" aria-label="Filter by category">
              {categories.map((category) => <button key={category} className={activeCategory === category ? 'category-chip selected' : 'category-chip'} onClick={() => setActiveCategory(category)}>{category}</button>)}
            </div>
            <div className="drama-grid">
              {visibleDramas.map((drama, index) => (
                <article className="drama-card" key={drama.id}>
                  <button className={`drama-poster ${drama.color}`} onClick={() => openSearch(drama.query)} aria-label={`Find ${drama.title} videos`}>
                    <span className="poster-index">0{index + 1}</span><span className="poster-symbol">{drama.accent}</span><span className="poster-type">AI DRAMA SEARCH</span>
                    <span className="poster-title">{drama.title}</span><span className="poster-mood">{drama.mood}</span>
                    <span className="poster-play">▶</span>
                  </button>
                  <div className="card-info"><div><span className="genre-label">{drama.genre}</span><h3>{drama.title}</h3></div>
                    <button className={favorites.includes(drama.id) ? 'favorite-button saved' : 'favorite-button'} onClick={() => toggleFavorite(drama.id)} aria-label={favorites.includes(drama.id) ? 'Remove from My List' : 'Add to My List'}>{favorites.includes(drama.id) ? '♥' : '♡'}</button>
                  </div>
                  <p className="card-description">{drama.description}</p>
                  <button className="find-link" onClick={() => openSearch(drama.query)}>Find episodes <span>↗</span></button>
                </article>
              ))}
              {visibleDramas.length === 0 && <div className="empty-state"><span>♡</span><h3>Your list is waiting</h3><p>Save a drama with the heart button and it will appear here.</p><button className="secondary-button" onClick={() => setActivePage('discover')}>Discover dramas</button></div>}
            </div>
          </section>
        )}

        {activePage === 'my-list' && (
          <section className="discovery-section" id="discovery">
            <div className="section-heading"><div><div className="section-kicker">YOUR PERSONAL COLLECTION</div><h2>My List</h2></div></div>
            <div className="drama-grid">
              {visibleDramas.map((drama, index) => (
                <article className="drama-card" key={drama.id}>
                  <button className={`drama-poster ${drama.color}`} onClick={() => openSearch(drama.query)}><span className="poster-index">0{index + 1}</span><span className="poster-symbol">{drama.accent}</span><span className="poster-type">AI DRAMA SEARCH</span><span className="poster-title">{drama.title}</span><span className="poster-mood">{drama.mood}</span><span className="poster-play">▶</span></button>
                  <div className="card-info"><div><span className="genre-label">{drama.genre}</span><h3>{drama.title}</h3></div><button className="favorite-button saved" onClick={() => toggleFavorite(drama.id)}>♥</button></div>
                  <p className="card-description">{drama.description}</p><button className="find-link" onClick={() => openSearch(drama.query)}>Find episodes <span>↗</span></button>
                </article>
              ))}
              {visibleDramas.length === 0 && <div className="empty-state"><span>♡</span><h3>Your list is waiting</h3><p>Save a drama with the heart button and it will appear here.</p><button className="secondary-button" onClick={() => setActivePage('discover')}>Discover dramas</button></div>}
            </div>
          </section>
        )}

        <section className="history-strip">
          <div><div className="section-kicker">PICK UP WHERE YOU LEFT OFF</div><h2>Recent searches</h2></div>
          {history.length ? <div className="history-list">{history.slice(0, 4).map((item) => <button key={item} onClick={() => openSearch(item)}>{item}<span>↗</span></button>)}</div> : <p>Your searches will appear here when you start exploring.</p>}
        </section>
      </main>

      <footer className="footer"><a className="brand footer-brand" href="#home"><span className="brand-mark">▶</span><span>AI DRAMA<span className="brand-accent"> HUB</span></span></a><span>Discover stories from publicly available sources.</span><span>© 2026 AI Drama Hub</span></footer>
      <nav className="mobile-nav" aria-label="Mobile navigation">
        <button className={activePage === 'home' ? 'mobile-nav-active' : ''} onClick={() => setActivePage('home')}><span>⌂</span>Home</button>
        <button className={activePage === 'discover' ? 'mobile-nav-active' : ''} onClick={() => { setActivePage('discover'); setActiveCategory('All') }}><span>⌕</span>Discover</button>
        <button className={activePage === 'my-list' ? 'mobile-nav-active' : ''} onClick={() => setActivePage('my-list')}><span>♡</span>My List</button>
      </nav>

      {selectedVideo && (
        <div className="video-modal-backdrop" role="presentation" onClick={() => setSelectedVideo(null)}>
          <section className="video-modal" role="dialog" aria-modal="true" aria-label={`Video player: ${selectedVideo.title}`} onClick={(event) => event.stopPropagation()}>
            <div className="video-modal-header"><div><span className="section-kicker">NOW PLAYING</span><h3>{selectedVideo.title}</h3></div><button className="close-results" onClick={() => setSelectedVideo(null)} aria-label="Close player">×</button></div>
            <div className="video-frame-wrap"><iframe src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(selectedVideo.id)}?autoplay=1&rel=0`} title={selectedVideo.title} allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen /></div>
            <p className="player-note">Playback is provided by YouTube. Some videos may still be unavailable for embedding or in your region. <a href={`https://www.youtube.com/watch?v=${selectedVideo.id}`} target="_blank" rel="noreferrer">Open on YouTube ↗</a></p>
          </section>
        </div>
      )}
    </div>
  )
}

export default App
