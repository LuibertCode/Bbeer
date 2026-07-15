import { useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { CommentsModal } from '@/components/comments-modal';
import { ThemedText } from '@/components/themed-text';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { useEngagement } from '@/contexts/engagement-context';
import { useThemeColor } from '@/hooks/use-theme-color';
import { getErrorMessage } from '@/lib/format';

const LIKE_COLOR = '#D64545';

export function BeerEngagement({ beerId }: { beerId: string }) {
  const { getEngagement, toggleLike } = useEngagement();
  const iconColor = useThemeColor({}, 'icon');

  const [likeCount, setLikeCount] = useState(0);
  const [commentCount, setCommentCount] = useState(0);
  const [likedByMe, setLikedByMe] = useState(false);
  const [liking, setLiking] = useState(false);
  const [commentsVisible, setCommentsVisible] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getEngagement(beerId).then((data) => {
      if (cancelled) return;
      setLikeCount(data.likeCount);
      setCommentCount(data.commentCount);
      setLikedByMe(data.likedByMe);
    });
    return () => {
      cancelled = true;
    };
  }, [beerId, getEngagement]);

  const handleToggleLike = async () => {
    if (liking) return;
    setLiking(true);
    const wasLiked = likedByMe;
    setLikedByMe(!wasLiked);
    setLikeCount((count) => count + (wasLiked ? -1 : 1));
    try {
      await toggleLike(beerId);
    } catch (error) {
      setLikedByMe(wasLiked);
      setLikeCount((count) => count + (wasLiked ? 1 : -1));
      Alert.alert('Action failed', getErrorMessage(error));
    } finally {
      setLiking(false);
    }
  };

  return (
    <>
      <View style={styles.row}>
        <Pressable onPress={handleToggleLike} disabled={liking} hitSlop={8} style={styles.action}>
          <IconSymbol
            name={likedByMe ? 'heart.fill' : 'heart'}
            size={20}
            color={likedByMe ? LIKE_COLOR : iconColor}
          />
          <ThemedText style={styles.countText}>{likeCount}</ThemedText>
        </Pressable>
        <Pressable onPress={() => setCommentsVisible(true)} hitSlop={8} style={styles.action}>
          <IconSymbol name="bubble.left" size={20} color={iconColor} />
          <ThemedText style={styles.countText}>{commentCount}</ThemedText>
        </Pressable>
      </View>

      <CommentsModal
        beerId={beerId}
        visible={commentsVisible}
        onClose={() => setCommentsVisible(false)}
        onCommentAdded={() => setCommentCount((count) => count + 1)}
        onCommentDeleted={() => setCommentCount((count) => Math.max(0, count - 1))}
      />
    </>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: 20,
  },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  countText: {
    fontSize: 13,
    opacity: 0.7,
  },
});
