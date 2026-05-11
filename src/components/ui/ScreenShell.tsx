import React from 'react';
import { View, StyleSheet, Platform } from 'react-native';

export function ScreenShell({ children }: { children: React.ReactNode }) {
    return <View style={styles.shell}>{children}</View>;
}

const styles = StyleSheet.create({
    shell: {
        flex: Platform.OS === 'web' ?  undefined : 1,
        width: '100%',
        maxWidth: Platform.OS === 'web' ? 1100 : undefined,
        alignSelf: 'center',
        marginTop: 16,
    },
});