import React, { useState, useRef } from 'react';
import { View, Text, StyleSheet, Dimensions, FlatList } from 'react-native';
import { Pressable } from '@/components/ui/Tap';
import { useAuthStore } from '@/stores/useAuthStore';
import { useRouter } from 'expo-router';
import { useThemeColors, shadows } from '@/theme';
import { ArrowRight, Eye, Handshake, Wallet } from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';

const { width } = Dimensions.get('window');

const slides = [
  { id: '1', title: 'Earn from what you already use', description: 'Games, apps, streaming, your internet. When a provider runs a campaign, you earn NRT for using it as you do every day.', icon: Handshake },
  { id: '2', title: 'You decide what counts', description: 'Only campaigns you join count. The provider reports how much you used and for how long, never what you watched, wrote or visited. Leave at any time.', icon: Eye },
  { id: '3', title: 'Use your NRT', description: 'Pay for services and subscriptions, trade it with other people, or withdraw it to your bank.', icon: Wallet },
];

export default function OnboardingScreen() {
  const colors = useThemeColors();
  const styles = createStyles(colors);
  const [currentIndex, setCurrentIndex] = useState(0);
  const { setHasOnboarded } = useAuthStore();
  const router = useRouter();
  const flatListRef = useRef<FlatList>(null);

  const handleNext = () => {
    if (currentIndex === slides.length - 1) {
      setHasOnboarded(true);
      router.replace('/(auth)');
    } else {
      flatListRef.current?.scrollToIndex({ index: currentIndex + 1, animated: true });
      setCurrentIndex(currentIndex + 1);
    }
  };

  const onScroll = (e: any) => {
    const x = e.nativeEvent.contentOffset.x;
    const index = Math.round(x / width);
    if (index !== currentIndex && index >= 0 && index < slides.length) {
      setCurrentIndex(index);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* Background Decorators */}
      <View style={styles.decorator} />
      <View style={styles.top}>
        {currentIndex < slides.length - 1 && (
          <Pressable accessibilityRole="button" hitSlop={12} onPress={() => { setHasOnboarded(true); router.replace('/(auth)'); }}><Text style={styles.skip}>Skip</Text></Pressable>
        )}
      </View>

      <FlatList
        ref={flatListRef}
        data={slides}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={16}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => {
          const Icon = item.icon;
          return (
            <View style={styles.slide}>
              <LinearGradient
                colors={[colors.bgSecondary, colors.bgPrimary]}
                style={styles.iconContainer}
              >
                <Icon size={64} color={colors.accentText} />
              </LinearGradient>
              <Text style={styles.title}>{item.title}</Text>
              <Text style={styles.description}>{item.description}</Text>
            </View>
          );
        }}
      />

      <View style={styles.footer}>
        <View style={styles.pagination}>
          {slides.map((_, i) => (
            <View
              key={i}
              style={[
                styles.dot,
                i === currentIndex ? styles.activeDot : styles.inactiveDot,
              ]}
            />
          ))}
        </View>

        <Pressable accessibilityRole="button" style={styles.button} onPress={handleNext}>
          <Text style={styles.buttonText}>
            {currentIndex === slides.length - 1 ? 'Get started' : 'Next'}
          </Text>
          <ArrowRight size={20} color={colors.bgPrimary} />
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const createStyles = (colors: any) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bgPrimary,
  },
  decorator: {
    position: 'absolute',
    top: -100,
    right: -100,
    width: 300,
    height: 300,
    borderRadius: 150,
    backgroundColor: 'rgba(5, 150, 105, 0.12)',
  },
  top: { height: 48, paddingHorizontal: 24, alignItems: 'flex-end', justifyContent: 'center' },
  skip: { fontSize: 16, fontWeight: '600', color: colors.textSecondary },
  slide: {
    width,
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  iconContainer: {
    width: 128,
    height: 128,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 32,
    borderWidth: 1,
    borderColor: colors.glassBorder,
    ...shadows.glow,
  },
  title: {
    fontSize: 24, letterSpacing: -0.6,
    fontWeight: '800',
    color: colors.textPrimary,
    marginBottom: 16,
    textAlign: 'center',
  },
  description: {
    fontSize: 16,
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 24,
    paddingHorizontal: 16,
  },
  footer: {
    padding: 32,
    alignItems: 'center',
  },
  pagination: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 32,
  },
  dot: {
    height: 8,
    borderRadius: 4,
  },
  activeDot: {
    width: 32,
    backgroundColor: colors.accentFill,
  },
  inactiveDot: {
    width: 8,
    backgroundColor: 'rgba(148, 163, 184, 0.3)',
  },
  button: {
    width: '100%',
    maxWidth: 320,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.textPrimary,
    paddingVertical: 16,
    borderRadius: 16,
    ...shadows.md,
  },
  buttonText: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.bgPrimary,
  },
});
