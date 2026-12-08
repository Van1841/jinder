import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '@/components/typography';
import Animated, { FadeIn, FadeInDown, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CandidateCardBody, JobCardBody } from '@/components/Cards';
import { CardExpanded } from '@/components/CardExpanded';
import { JobFilterSheet } from '@/components/JobFilterSheet';
import { SuperApplyModal } from '@/components/SuperApplyModal';
import { SwipeTutorial } from '@/components/SwipeTutorial';
import { BrandMark } from '@/components/Mascot';
import { SwipeDeck, SwipeDeckHandle } from '@/components/SwipeDeck';
import { TwFab } from '@/components/ThirdWheel';
import { VideoModal } from '@/components/VideoModal';
import { AppText, Button, Chip, PressableScale } from '@/components/ui';
import { APP_NAME } from '@/brand';
import { DEMO_DATA, EXTERNAL_JOBS } from '@/config';
import { activeFilterCount, matchesFilters, NO_FILTERS, type JobFilters } from '@/core/filters';
import { jobsForSearch, SUPER_APPLIES_PER_DAY, shouldNudge, superLeft } from '@/core/logic';
import type { Candidate, Job, SwipeDir } from '@/core/types';
import { useTr } from '@/i18n';
import { notify } from '@/lib/confirm';
import { jobTitle } from '@/lib/display';
import { buildApplication, flushApplications, recordApplication } from '@/lib/applications';
import { useExternalJobsSync } from '@/lib/external';
import { registerForPush, setupNotificationHandler } from '@/lib/push';
import { useVerifiedSync } from '@/lib/verification';
import { openResume } from '@/lib/resume';
import { buildDeck, getMe, getProof, useStore } from '@/store';
import { useUi } from '@/store/ui';
import { colors } from '@/theme';

export default function Discover() {
  const { t } = useTr();
  const insets = useSafeAreaInsets();
  const me = useStore((s) => getMe(s));
  const users = useStore((s) => s.users);
  const session = useStore((s) => s.session);
  const jobs = useStore((s) => s.jobs);
  const external = useStore((s) => s.external);
  const swipes = useStore((s) => s.swipes);
  const testResults = useStore((s) => s.testResults);
  const jobFilters = useStore((s) => s.jobFilters);
  const setJobFilters = useStore((s) => s.setJobFilters);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [testedOnly, setTestedOnly] = useState(false);
  const [realOnly, setRealOnly] = useState(false);
  const reportedJobs = useStore((s) => s.reportedJobs);
  const [watching, setWatching] = useState(false);
  const lastNudgeAt = useStore((s) => s.tw.lastNudgeAt);
  const matchCount = useStore((s) => s.matches.filter((m) => m.candidateId === s.session).length);
  const twOpen = useUi((s) => s.twOpen);
  const matchOpen = useUi((s) => s.matchId);
  const deckRef = useRef<SwipeDeckHandle>(null);
  const superLog = useStore((s) => s.superLog);
  // Job being super applied to (note box open), the card shown big, ids passed for now, and the "Applied" flash.
  const [superFor, setSuperFor] = useState<Job | null>(null);
  const [expanded, setExpanded] = useState<Job | Candidate | null>(null);
  const [passed, setPassed] = useState<string[]>([]);
  const [toast, setToast] = useState<{ id: number; text: string; super: boolean } | null>(null);
  const pendingNote = useRef<string | undefined>(undefined);
  const tutorialSeen = useStore((s) => s.tutorialSeen);
  const [tutorial, setTutorial] = useState(false);

  const isCandidate = me?.role === 'candidate';
  useExternalJobsSync();
  const myJobs = useMemo(() => jobs.filter((j) => j.companyId === me?.id), [jobs, me?.id]);
  const [pickedJob, setPickedJob] = useState<string | undefined>();
  const jobId = myJobs.some((j) => j.id === pickedJob) ? pickedJob : myJobs[0]?.id;

  const fullDeck = useMemo(
    () => buildDeck({ users, session, jobs, external, reportedJobs, swipes, testResults }, jobId, { testedOnly, realOnly }),
    [users, session, jobs, external, reportedJobs, swipes, testResults, jobId, testedOnly, realOnly],
  );
  const seeker = isCandidate ? me?.candidate : undefined;
  // A job seeker sees their profile's field and area; the filter sheet (category, type, remote, country, words) changes that.
  const narrow = useCallback(
    (f: JobFilters) =>
      seeker
        ? jobsForSearch(seeker, fullDeck as Job[], f).filter((j) => matchesFilters(j, f, jobTitle(t, j)))
        : fullDeck,
    [seeker, fullDeck, t],
  );
  const countLeft = useCallback((f: JobFilters) => narrow(f).length, [narrow]);
  const filteredDeck = useMemo(() => narrow(jobFilters), [narrow, jobFilters]);
  const filterCount = isCandidate ? activeFilterCount(jobFilters) : 0;
  // "Pass" sends a card to the back of the deck for now. It is not a reject, so nothing is saved.
  const deck = useMemo(() => {
    if (!passed.length) return filteredDeck;
    const skip = new Set(passed);
    return [...filteredDeck.filter((x) => !skip.has(x.id)), ...passed.flatMap((id) => filteredDeck.filter((x) => x.id === id))];
  }, [filteredDeck, passed]);

  // Company side: does the candidate on top have an intro video to watch?
  const top = !isCandidate ? (deck[0] as Candidate | undefined) : undefined;
  const topProof = top ? getProof({ users, testResults }, top.id) : null;
  const topHasVideo = !!topProof?.hasVideo;
  const topHasResume = !!topProof?.hasResume;
  const topReal = top ? users.find((u) => u.id === top.id)?.candidate : undefined;
  const topVideoUri = topReal?.videoUri;

  // Blue ticks for the people on the next few cards (the company behind a job, or the candidate).
  useVerifiedSync(deck.slice(0, 6).map((x) => (isCandidate ? (x as Job).companyId : x.id)));

  const mySwipes = useMemo(() => swipes.filter((s) => s.userId === session), [swipes, session]);
  const swipeCount = mySwipes.length;
  const rightCount = mySwipes.filter((s) => s.dir !== 'left').length;
  const superRemaining = superLeft(superLog ?? [], session ?? '');

  // ThirdWheel speaks up when a job seeker is getting nowhere.
  useEffect(() => {
    if (!isCandidate || twOpen || matchOpen) return;
    if (!shouldNudge({ swipeCount, rightCount, matchCount, deckEmpty: deck.length === 0, lastNudgeAt })) return;
    const id = setTimeout(() => useUi.getState().openTw('nudge'), 900);
    return () => clearTimeout(id);
  }, [isCandidate, twOpen, matchOpen, swipeCount, rightCount, matchCount, deck.length, lastNudgeAt]);

  // Notifications: ask once the tutorial is out of the way, and keep our server's copy of this phone's address fresh.
  const pushEnabled = useStore((s) => s.pushEnabled);
  useEffect(() => {
    setupNotificationHandler();
    if (me && tutorialSeen && pushEnabled) void registerForPush(me.id, me.role);
  }, [me?.id, me?.role, tutorialSeen, pushEnabled]); // eslint-disable-line react-hooks/exhaustive-deps

  // First time on the deck: show how swiping works.
  useEffect(() => {
    if (!me || tutorialSeen) return;
    const id = setTimeout(() => setTutorial(true), 500);
    return () => clearTimeout(id);
  }, [me, tutorialSeen]);

  // Applications that could not be saved earlier (offline, server down) are sent again whenever this screen opens.
  useEffect(() => {
    void flushApplications();
  }, []);

  // The "Applied" flash goes away by itself.
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 1500);
    return () => clearTimeout(id);
  }, [toast]);

  if (!me) return null;

  const onSwipe = (item: Job | Candidate, dir: SwipeDir) => {
    const note = dir === 'up' ? pendingNote.current : undefined;
    pendingNote.current = undefined;
    const match = useStore.getState().swipe(item, dir, jobId, undefined, note);
    if (match) useUi.getState().showMatch(match.id);
    // Every apply is saved on our server (Postgres) with the full profile, the job and the super-apply note.
    if (isCandidate && dir !== 'left' && me) {
      const app = buildApplication(me, item as Job, jobTitle(t, item as Job), dir, note);
      if (app) recordApplication(app);
    }
    // Applying stays inside the app for now: say so on screen instead of sending the person to another site.
    if (!match && isCandidate && dir !== 'left') setToast({ id: Date.now(), text: dir === 'up' ? t('discover.superApplied') : t('discover.applied'), super: dir === 'up' });
  };

  const onPass = (item: Job | Candidate) => setPassed((p) => [...p.filter((id) => id !== item.id), item.id]);

  /** Swipe up or the star button: ask why they are the best fit, then send. Out of super applies: say so. */
  const requestSuper = (item?: Job | Candidate) => {
    const job = (item ?? deck[0]) as Job | undefined;
    if (!isCandidate || !job) return;
    if (superRemaining <= 0) {
      notify(t('discover.superNoneTitle'), t('discover.superNoneBody', { max: SUPER_APPLIES_PER_DAY }));
      return;
    }
    setExpanded(null);
    setSuperFor(job);
  };

  const sendSuper = (note: string) => {
    pendingNote.current = note;
    setSuperFor(null);
    deckRef.current?.swipe('up');
  };

  /** Buttons inside the big card: close it, then do the same as the buttons under the deck. */
  const fromExpanded = (act: () => void) => {
    setExpanded(null);
    setTimeout(act, 80);
  };

  const onViewResume = async () => {
    if (!top) return;
    if (topReal?.resumeUri) {
      const ok = await openResume(topReal.resumeUri, topReal.resumeName ?? 'CV');
      if (!ok) notify(t('discover.viewResume'), t('discover.resumeFailed'));
    } else {
      notify(t('discover.resumeDemoTitle'), t('discover.resumeDemoBody'));
    }
  };

  const profile = me.candidate;
  const scopeChips =
    isCandidate && profile
      ? [t(`categories.${profile.category}`), ...profile.alsoOpenTo.map((c) => t(`categories.${c}`)), t(`scope.${profile.scope}`)]
      : [];

  const empty = (
    <Animated.View entering={FadeIn} style={styles.empty}>
      <Ionicons name={isCandidate ? 'search-outline' : 'people-outline'} size={54} color={colors.red} />
      <AppText variant="title" style={{ textAlign: 'center' }}>
        {t('discover.emptyTitle')}
      </AppText>
      <AppText variant="dim" style={{ textAlign: 'center' }}>
        {isCandidate ? t('discover.emptyCandidate') : t('discover.emptyCompany')}
      </AppText>
      {isCandidate && filterCount ? <Button label={t('filters.clear')} onPress={() => setJobFilters(NO_FILTERS)} /> : null}
      {isCandidate ? <Button label={t('profile.searchArea')} variant="ghost" onPress={() => router.push('/edit-profile')} /> : null}
      <Button label={t('discover.showAgain')} variant="ghost" onPress={() => useStore.getState().resetSwipes(jobId)} />
      {isCandidate ? <Button label={t('tw.analyseMe')} onPress={() => useUi.getState().openTw('chat')} /> : null}
    </Animated.View>
  );

  return (
    <View style={[styles.root, { paddingTop: insets.top + 8 }]}>
      <View style={styles.header}>
        <BrandMark size={30} />
        <AppText variant="h2" style={{ letterSpacing: 0.5, flex: 1 }}>
          {APP_NAME}
        </AppText>
        <PressableScale onPress={() => setTutorial(true)} accessibilityLabel={t('tut.title')} hitSlop={10}>
          <Ionicons name="help-circle-outline" size={26} color={colors.textDim} />
        </PressableScale>
      </View>

      {isCandidate ? (
        <View style={styles.filterRow}>
          <PressableScale onPress={() => router.push('/edit-profile')} style={styles.filters} accessibilityLabel={t('profile.searchArea')}>
            <Ionicons name="options-outline" size={16} color={colors.textDim} />
            <Text style={styles.filterText} numberOfLines={1}>
              {scopeChips.join(' · ')}
            </Text>
          </PressableScale>
          <PressableScale onPress={() => setFiltersOpen(true)} style={[styles.filterBtn, filterCount > 0 && styles.filterBtnOn]} accessibilityLabel={t('filters.title')}>
            <Ionicons name="funnel-outline" size={16} color={filterCount ? '#fff' : colors.text} />
            <Text style={[styles.filterBtnText, filterCount > 0 && { color: '#fff' }]}>{filterCount ? `${t('filters.title')} · ${filterCount}` : t('filters.title')}</Text>
          </PressableScale>
          {DEMO_DATA ? <Chip label={t('ext.realOnly')} selected={realOnly} onPress={() => setRealOnly((v) => !v)} /> : null}
        </View>
      ) : null}

      {isCandidate && EXTERNAL_JOBS && profile && (!external.fetchedAt || external.jobs.length === 0) ? (
        <Text style={styles.status}>
          {external.fetchedAt ? t('ext.statusNone', { category: t(`categories.${profile.category}`) }) : t('ext.statusOffline')}
        </Text>
      ) : null}

      {isCandidate ? null : myJobs.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={styles.jobChips}>
          {myJobs.map((j) => (
            <Chip key={j.id} label={jobTitle(t, j)} selected={j.id === jobId} onPress={() => setPickedJob(j.id)} />
          ))}
          <Chip
            label={t('discover.testedOnly')}
            selected={testedOnly}
            onPress={() => setTestedOnly((v) => !v)}
            icon={<Ionicons name="ribbon-outline" size={16} color={testedOnly ? '#fff' : colors.textDim} />}
          />
        </ScrollView>
      ) : null}

      {!isCandidate && !myJobs.length ? (
        <Animated.View entering={FadeIn} style={styles.empty}>
          <Ionicons name="briefcase-outline" size={54} color={colors.red} />
          <AppText variant="title" style={{ textAlign: 'center' }}>
            {t('discover.postFirstTitle')}
          </AppText>
          <AppText variant="dim" style={{ textAlign: 'center' }}>
            {t('discover.postFirstSub')}
          </AppText>
          <Button label={t('discover.postJob')} onPress={() => router.push('/post-job')} />
        </Animated.View>
      ) : deck.length === 0 ? (
        empty
      ) : (
        <>
          <SwipeDeck<Job | Candidate>
            ref={deckRef}
            items={deck}
            onSwipe={onSwipe}
            onPass={isCandidate ? onPass : undefined}
            onTap={setExpanded}
            onSuperRequest={isCandidate ? requestSuper : undefined}
            likeLabel={isCandidate ? t('discover.apply') : t('discover.interested')}
            nopeLabel={isCandidate ? t('discover.skip') : t('discover.pass')}
            superLabel={t('discover.superStamp')}
            passLabel={t('discover.passStamp')}
            renderCard={(item) => (isCandidate ? <JobCardBody job={item as Job} /> : <CandidateCardBody c={item as Candidate} />)}
          />
          {!isCandidate && (topHasVideo || topHasResume) ? (
            <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 10, paddingTop: 6 }}>
              {topHasVideo ? (
                <PressableScale onPress={() => setWatching(true)} style={styles.watch} accessibilityLabel={t('discover.watchVideo')}>
                  <Ionicons name="play-circle" size={20} color={colors.red} />
                  <Text style={styles.watchText}>{t('discover.watchVideo')}</Text>
                </PressableScale>
              ) : null}
              {topHasResume ? (
                <PressableScale onPress={onViewResume} style={styles.watch} accessibilityLabel={t('discover.viewResume')}>
                  <Ionicons name="document-text" size={20} color={colors.red} />
                  <Text style={styles.watchText}>{t('discover.viewResume')}</Text>
                </PressableScale>
              ) : null}
            </View>
          ) : null}
          <Animated.View entering={FadeInDown.delay(150)} style={[styles.actions, { paddingBottom: 12 }]}>
            <PressableScale onPress={() => deckRef.current?.swipe('left')} style={styles.noBtn} accessibilityLabel={isCandidate ? t('discover.skip') : t('discover.pass')}>
              <Ionicons name="close" size={32} color={colors.red} />
            </PressableScale>
            {isCandidate ? (
              <PressableScale onPress={() => requestSuper()} style={styles.superBtn} accessibilityLabel={t('discover.superApply')}>
                <Ionicons name="star" size={26} color={colors.amber} />
                <View style={styles.superCount}>
                  <Text style={styles.superCountText}>{superRemaining}</Text>
                </View>
              </PressableScale>
            ) : null}
            <PressableScale onPress={() => deckRef.current?.swipe('right')} style={styles.yesBtn} accessibilityLabel={isCandidate ? t('discover.apply') : t('discover.interested')}>
              <Ionicons name="checkmark" size={34} color="#fff" />
            </PressableScale>
          </Animated.View>
          {toast ? (
            <Animated.View key={toast.id} entering={FadeInDown.springify()} exiting={FadeOut} style={[styles.toast, toast.super && styles.toastSuper]} pointerEvents="none">
              <Ionicons name={toast.super ? 'star' : 'checkmark-circle'} size={20} color={toast.super ? colors.amber : colors.green} />
              <Text style={styles.toastText}>{toast.text}</Text>
            </Animated.View>
          ) : null}
        </>
      )}

      {filtersOpen ? <JobFilterSheet visible value={jobFilters} jobs={fullDeck as Job[]} count={countLeft} onChange={setJobFilters} onClose={() => setFiltersOpen(false)} /> : null}

      <CardExpanded
        visible={!!expanded}
        onClose={() => setExpanded(null)}
        footer={
          <>
            <PressableScale onPress={() => fromExpanded(() => deckRef.current?.swipe('left'))} style={styles.noBtn} accessibilityLabel={isCandidate ? t('discover.skip') : t('discover.pass')}>
              <Ionicons name="close" size={30} color={colors.red} />
            </PressableScale>
            {isCandidate ? (
              <PressableScale onPress={() => requestSuper(expanded ?? undefined)} style={styles.superBtn} accessibilityLabel={t('discover.superApply')}>
                <Ionicons name="star" size={26} color={colors.amber} />
                <View style={styles.superCount}>
                  <Text style={styles.superCountText}>{superRemaining}</Text>
                </View>
              </PressableScale>
            ) : null}
            <PressableScale onPress={() => fromExpanded(() => deckRef.current?.swipe('right'))} style={styles.yesBtn} accessibilityLabel={isCandidate ? t('discover.apply') : t('discover.interested')}>
              <Ionicons name="checkmark" size={32} color="#fff" />
            </PressableScale>
          </>
        }
      >
        {expanded ? isCandidate ? <JobCardBody job={expanded as Job} expanded /> : <CandidateCardBody c={expanded as Candidate} expanded /> : null}
      </CardExpanded>
      <SwipeTutorial
        visible={tutorial}
        isCandidate={!!isCandidate}
        onClose={() => {
          setTutorial(false);
          useStore.getState().setTutorialSeen(true);
        }}
      />
      <SuperApplyModal
        key={superFor?.id ?? 'none'}
        visible={!!superFor}
        jobTitle={superFor ? `${jobTitle(t, superFor)} · ${superFor.company}` : ''}
        left={superRemaining}
        onSend={sendSuper}
        onCancel={() => setSuperFor(null)}
      />

      {isCandidate ? <TwFab /> : null}
      {top ? <VideoModal visible={watching} uri={topVideoUri} name={top.name} onClose={() => setWatching(false)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 20, paddingBottom: 8 },
  filterRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 20, marginBottom: 10 },
  filters: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    maxWidth: '58%',
  },
  status: { color: colors.textDim, fontSize: 12, marginHorizontal: 20, marginBottom: 8 },
  filterBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 999, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  filterBtnOn: { backgroundColor: colors.red, borderColor: colors.red },
  filterBtnText: { color: colors.text, fontSize: 13, fontWeight: '700' },
  filterText: { color: colors.textDim, fontSize: 13, fontWeight: '600', flexShrink: 1 },
  jobChips: { paddingHorizontal: 20, paddingBottom: 10, gap: 8 },
  watch: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 9, borderRadius: 999, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  watchText: { color: colors.text, fontWeight: '700', fontSize: 14 },
  actions: { flexDirection: 'row', justifyContent: 'center', gap: 28, paddingTop: 8 },
  noBtn: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  superBtn: {
    width: 56,
    height: 56,
    borderRadius: 28,
    marginTop: 6,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: 'rgba(245,184,65,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  superCount: { position: 'absolute', top: -4, right: -4, minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5, backgroundColor: colors.amber, alignItems: 'center', justifyContent: 'center' },
  superCountText: { color: '#1a1200', fontSize: 11, fontWeight: '900' },
  toast: {
    position: 'absolute',
    top: 120,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 999,
    backgroundColor: 'rgba(20,20,23,0.96)',
    borderWidth: 1,
    borderColor: 'rgba(61,220,151,0.6)',
    zIndex: 50,
  },
  toastSuper: { borderColor: 'rgba(245,184,65,0.7)' },
  toastText: { color: colors.text, fontSize: 15, fontWeight: '800' },
  yesBtn: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: colors.red,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.red,
    shadowOpacity: 0.55,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, padding: 32 },
});
