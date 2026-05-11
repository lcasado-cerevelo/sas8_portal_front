// src/components/ui/StepWizard.tsx
import React from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../../theme/colors';

interface StepWizardProps {
  steps: string[];
  currentStep: number;
  completedSteps?: Set<number>;
  disabled?: boolean;
  onStepPress?: (stepIndex: number) => void;
}

export function StepWizard({steps, currentStep, completedSteps, disabled, onStepPress}: StepWizardProps) {
  return (
    <View style={styles.wrapper}>
      {/* Progress bar */}
      <View style={styles.progressBar}>
        <View style={[styles.progressFill, { width: `${((currentStep) / (steps.length - 1)) * 100}%` }]} />
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.container}>
        {steps.map((step, i) => {
          const isDone   = i < currentStep;
          const isActive = i === currentStep;
          const canClickStep =
              !!completedSteps?.has(i) &&
              i !== currentStep &&
              !disabled;
          return (
            <React.Fragment key={i}>
              <TouchableOpacity
                  style={styles.stepItem}
                  disabled={!canClickStep}
                  onPress={() => onStepPress?.(i)}
              >
                <View style={[styles.circle, isDone && styles.done, isActive && styles.active]}>
                  {isDone
                    ? <Ionicons name="checkmark" size={11} color="#fff" />
                    : <Text style={[styles.num, isActive && styles.numActive]}>{i + 1}</Text>}
                </View>
                <Text style={[styles.label, isDone && styles.labelDone, isActive && styles.labelActive]} numberOfLines={2}>
                  {formatStepLabel(step)}
                </Text>
              </TouchableOpacity>
              {i < steps.length - 1 && (
                <View style={[styles.connector, isDone && styles.connDone]} />
              )}
            </React.Fragment>
          );
        })}
      </ScrollView>

      <View style={styles.stepCounter}>
        <Text style={styles.stepCounterTxt}>Paso {currentStep + 1} de {steps.length}</Text>
      </View>
    </View>
  );
}

function formatStepLabel(label: string): string {
  const parts = String(label ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return label;
  return `${parts[0]}\n${parts.slice(1).join(' ')}`;
}

const styles = StyleSheet.create({
  wrapper: {
    backgroundColor: Colors.bgCard,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    marginTop: 0,
  },
  progressBar:   { height: 2, backgroundColor: Colors.borderLight },
  progressFill:  { height: 2, backgroundColor: Colors.teal },
  container:     { flexDirection: 'row', alignItems: 'flex-start', paddingHorizontal: 14, paddingTop: 10, paddingBottom: 8 },
  stepItem:      { alignItems: 'center', justifyContent: 'flex-start', minWidth: 70, height: 56 },
  circle:        { width: 24, height: 24, borderRadius: 12, backgroundColor: Colors.bgPage, borderWidth: 1.5, borderColor: Colors.border, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  done:          { backgroundColor: Colors.teal, borderColor: Colors.teal },
  active:        { backgroundColor: Colors.primary, borderColor: Colors.primary },
  num:           { fontSize: 11, fontWeight: '700', color: Colors.textMuted },
  numActive:     { color: '#fff' },
  label:         { fontSize: 9, color: Colors.textMuted, textAlign: 'center', lineHeight: 12, minWidth: 58, maxWidth: 76, minHeight: 24 },
  labelDone:     { color: Colors.teal },
  labelActive:   { color: Colors.primary, fontWeight: '700' },
  connector:     { width: 14, height: 1.5, backgroundColor: Colors.border, marginTop: 12, marginHorizontal: 1 },
  connDone:      { backgroundColor: Colors.teal },
  stepCounter:   { paddingHorizontal: 14, paddingBottom: 6 },
  stepCounterTxt:{ fontSize: 10, color: Colors.textMuted },
});
