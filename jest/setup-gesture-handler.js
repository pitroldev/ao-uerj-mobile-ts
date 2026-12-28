/* global jest */
// Capture native gesture callbacks without loading RNGH's native/Fabric module.
jest.mock('react-native-gesture-handler', () => {
  const React = require('react');
  const { View, ScrollView, FlatList, TextInput } = require('react-native');
  const createGesture = type => {
    const gesture = { type, callbacks: {} };
    for (const setting of [
      'minDistance',
      'enabled',
      'activeOffsetX',
      'failOffsetY',
      'numberOfTaps',
    ]) {
      gesture[setting] = () => gesture;
    }
    for (const method of [
      'onBegin',
      'onStart',
      'onChange',
      'onUpdate',
      'onEnd',
      'onFinalize',
    ]) {
      gesture[method] = callback => {
        gesture.callbacks[method] = callback;
        return gesture;
      };
    }
    return gesture;
  };
  return {
    Gesture: {
      Pan: () => createGesture('Pan'),
      Pinch: () => createGesture('Pinch'),
      Tap: () => createGesture('Tap'),
      Simultaneous: (...gestures) => ({ type: 'Simultaneous', gestures }),
    },
    GestureDetector: ({ gesture, children }) =>
      React.createElement(
        View,
        { gesture, testID: 'mock-gesture-detector' },
        children,
      ),
    GestureHandlerRootView: View,
    ScrollView,
    FlatList,
    TextInput,
  };
});
