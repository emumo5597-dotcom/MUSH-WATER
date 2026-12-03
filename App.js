
import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  SafeAreaView,
  StatusBar,
  Alert,
} from 'react-native';

const COLORS = {
  background: '#07111F',
  card: '#122238',
  blue: '#168BFF',
  green: '#19C784',
  red: '#F04452',
  orange: '#FFAA36',
  white: '#FFFFFF',
  muted: '#9BAFC5',
};

export default function App() {
  const [connectionMode, setConnectionMode] = useState('direct');
  const [ipAddress, setIpAddress] = useState('192.168.4.1');
  const [connected, setConnected] = useState(false);
  const [loading, setLoading] = useState(false);

  const [waterDepth, setWaterDepth] = useState(0);
  const [percentage, setPercentage] = useState(0);
  const [inletValve, setInletValve] = useState('CLOSED');
  const [drainValve, setDrainValve] = useState('CLOSED');
  const [systemMode, setSystemMode] = useState('STANDBY');
  const [alarm, setAlarm] = useState('NONE');
  const [lastUpdated, setLastUpdated] = useState('--');

  const baseUrl = `http://${ipAddress.trim()}`;

  const refreshStatus = useCallback(async () => {
    if (!ipAddress.trim()) return;

    try {
      const response = await fetch(`${baseUrl}/api/status`);

      if (!response.ok) {
        throw new Error('Status request failed');
      }

      const data = await response.json();

      setWaterDepth(Number(data.waterDepthCm ?? data.waterDepth ?? 0));
      setPercentage(Number(data.percentage ?? 0));
      setInletValve(data.inletValve ?? 'CLOSED');
      setDrainValve(data.drainValve ?? 'CLOSED');
      setSystemMode(data.mode ?? 'STANDBY');
      setAlarm(data.error ?? data.alarm ?? 'NONE');

      setConnected(true);
      setLastUpdated(new Date().toLocaleTimeString());
    } catch (error) {
      setConnected(false);
    }
  }, [baseUrl, ipAddress]);

  useEffect(() => {
    refreshStatus();

    const timer = setInterval(refreshStatus, 3000);

    return () => clearInterval(timer);
  }, [refreshStatus]);

  const sendCommand = async (action) => {
    if (!connected) {
      Alert.alert(
        'Not connected',
        'Connect to the ESP32 Wi-Fi before sending commands.'
      );
      return;
    }

    setLoading(true);

    try {
      const response = await fetch(`${baseUrl}/api/control`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ action }),
      });

      if (!response.ok) {
        throw new Error('Command failed');
      }

      Alert.alert('MUSH WATER', `${action} command sent successfully.`);
      await refreshStatus();
    } catch (error) {
      Alert.alert(
        'Command failed',
        'Check your Wi-Fi connection and ESP32 firmware.'
      );
    } finally {
      setLoading(false);
    }
  };

  const ValveCard = ({ title, status }) => {
    const isOpen = String(status).toUpperCase() === 'OPEN';

    return (
      <View style={styles.valveCard}>
        <Text style={styles.cardTitle}>{title}</Text>
        <Text style={[
          styles.valveStatus,
          { color: isOpen ? COLORS.green : COLORS.red }
        ]}>
          {String(status).toUpperCase()}
        </Text>
        <Text style={styles.smallText}>
          {isOpen ? 'Valve active' : 'Valve inactive'}
        </Text>
      </View>
    );
  };

  const ActionButton = ({ title, color, action }) => (
    <TouchableOpacity
      style={[styles.actionButton, { backgroundColor: color }]}
      disabled={loading}
      onPress={() => sendCommand(action)}
    >
      <Text style={styles.buttonText}>{title}</Text>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="light-content" backgroundColor={COLORS.background} />

      <ScrollView contentContainerStyle={styles.container}>

        {/* HEADER */}
        <View style={styles.header}>
          <View>
            <Text style={styles.logo}>MUSH WATER</Text>
            <Text style={styles.subtitle}>SMART WATER CONTROL SYSTEM</Text>
          </View>

          <View style={[
            styles.connectionDot,
            { backgroundColor: connected ? COLORS.green : COLORS.red }
          ]} />
        </View>

        {/* CONNECTION */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Wi-Fi CONNECTION</Text>

          <View style={styles.modeRow}>
            <TouchableOpacity
              style={[
                styles.modeButton,
                connectionMode === 'direct' && styles.selectedMode
              ]}
              onPress={() => {
                setConnectionMode('direct');
                setIpAddress('192.168.4.1');
              }}
            >
              <Text style={styles.buttonText}>ESP32 Wi-Fi</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.modeButton,
                connectionMode === 'home' && styles.selectedMode
              ]}
              onPress={() => {
                setConnectionMode('home');
                setIpAddress('');
              }}
            >
              <Text style={styles.buttonText}>Home Tenda Wi-Fi</Text>
            </TouchableOpacity>
          </View>

          <TextInput
            style={styles.input}
            value={ipAddress}
            onChangeText={setIpAddress}
            placeholder="Enter ESP32 IP address"
            placeholderTextColor={COLORS.muted}
            keyboardType="numbers-and-punctuation"
            autoCapitalize="none"
          />

          <View style={styles.connectionRow}>
            <Text style={{
              color: connected ? COLORS.green : COLORS.red,
              fontWeight: 'bold'
            }}>
              {connected ? 'CONNECTED' : 'DISCONNECTED'}
            </Text>

            <TouchableOpacity
              style={styles.refreshButton}
              onPress={refreshStatus}
            >
              <Text style={styles.buttonText}>REFRESH</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* WATER LEVEL */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>WATER LEVEL MONITOR</Text>

          <View style={styles.levelRow}>
            <View>
              <Text style={styles.bigNumber}>
                {waterDepth.toFixed(1)}
              </Text>
              <Text style={styles.smallText}>Centimetres</Text>
            </View>

            <View style={styles.percentageBox}>
              <Text style={styles.percentageNumber}>
                {percentage.toFixed(0)}%
              </Text>
              <Text style={styles.smallText}>Tank level</Text>
            </View>
          </View>

          <View style={styles.progressBackground}>
            <View style={[
              styles.progressFill,
              { width: `${Math.max(0, Math.min(100, percentage))}%` }
            ]} />
          </View>

          <Text style={styles.smallText}>
            Trough depth: 40 cm | Target stop level: 30 cm
          </Text>
        </View>

        {/* VALVES */}
        <Text style={styles.sectionHeading}>VALVE STATUS</Text>

        <View style={styles.valveRow}>
          <View style={{ flex: 1 }}>
            <ValveCard title="INLET VALVE" status={inletValve} />
          </View>

          <View style={{ flex: 1 }}>
            <ValveCard title="DRAIN VALVE" status={drainValve} />
          </View>
        </View>

        {/* SYSTEM STATUS */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>SYSTEM STATUS</Text>

          <View style={styles.statusRow}>
            <Text style={styles.smallText}>Operating mode</Text>
            <Text style={styles.statusValue}>{systemMode}</Text>
          </View>

          <View style={styles.statusRow}>
            <Text style={styles.smallText}>Alarm / Error</Text>
            <Text style={[
              styles.statusValue,
              { color: alarm === 'NONE' ? COLORS.green : COLORS.red }
            ]}>
              {alarm}
            </Text>
          </View>

          <View style={styles.statusRow}>
            <Text style={styles.smallText}>Last update</Text>
            <Text style={styles.statusValue}>{lastUpdated}</Text>
          </View>
        </View>

        {/* AUTOMATIC CONTROL */}
        <Text style={styles.sectionHeading}>AUTOMATIC CONTROL</Text>

        <View style={styles.card}>
          <ActionButton
            title="START AUTOMATIC MODE"
            color={COLORS.green}
            action="AUTO"
          />
        </View>

        {/* MANUAL CONTROL */}
        <Text style={styles.sectionHeading}>MANUAL CONTROL</Text>

        <View style={styles.card}>
          <ActionButton
            title="OPEN INLET VALVE"
            color={COLORS.blue}
            action="INLET_OPEN"
          />

          <ActionButton
            title="CLOSE INLET VALVE"
            color={COLORS.red}
            action="INLET_CLOSE"
          />

          <ActionButton
            title="OPEN DRAIN VALVE"
            color={COLORS.orange}
            action="DRAIN_OPEN"
          />

          <ActionButton
            title="CLOSE DRAIN VALVE"
            color={COLORS.red}
            action="DRAIN_CLOSE"
          />
        </View>

        {/* SYSTEM COMMANDS */}
        <Text style={styles.sectionHeading}>SYSTEM COMMANDS</Text>

        <View style={styles.card}>
          <ActionButton
            title="DRAIN SYSTEM"
            color={COLORS.orange}
            action="DRAIN"
          />

          <ActionButton
            title="PAUSE SYSTEM"
            color={COLORS.red}
            action="PAUSE"
          />
        </View>

        {/* FOOTER */}
        <View style={styles.footer}>
          <Text style={styles.logo}>MUSH WATER</Text>
          <Text style={styles.smallText}>
            ESP32 SMART WATER MANAGEMENT
          </Text>
          <Text style={styles.smallText}>
            Version 1.0.0
          </Text>
        </View>

      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: COLORS.background,
  },

  container: {
    padding: 16,
    paddingBottom: 40,
  },

  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 25,
  },

  logo: {
    color: COLORS.white,
    fontSize: 25,
    fontWeight: 'bold',
    letterSpacing: 1,
  },

  subtitle: {
    color: COLORS.muted,
    fontSize: 10,
    marginTop: 5,
  },

  connectionDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
  },

  card: {
    backgroundColor: COLORS.card,
    borderRadius: 15,
    padding: 17,
    marginBottom: 17,
  },

  sectionTitle: {
    color: COLORS.blue,
    fontWeight: 'bold',
    fontSize: 14,
    marginBottom: 16,
  },

  sectionHeading: {
    color: COLORS.white,
    fontSize: 17,
    fontWeight: 'bold',
    marginBottom: 12,
    marginTop: 8,
  },

  modeRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 15,
  },

  modeButton: {
    flex: 1,
    padding: 12,
    borderRadius: 9,
    backgroundColor: '#263B54',
    alignItems: 'center',
  },

  selectedMode: {
    backgroundColor: COLORS.blue,
  },

  input: {
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: '#344B65',
    borderRadius: 9,
    padding: 12,
    color: COLORS.white,
    marginBottom: 15,
  },

  connectionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },

  refreshButton: {
    backgroundColor: COLORS.blue,
    padding: 10,
    borderRadius: 8,
  },

  levelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },

  bigNumber: {
    color: COLORS.white,
    fontSize: 48,
    fontWeight: 'bold',
  },

  percentageBox: {
    alignItems: 'flex-end',
  },

  percentageNumber: {
    color: COLORS.green,
    fontSize: 35,
    fontWeight: 'bold',
  },

  progressBackground: {
    height: 13,
    backgroundColor: '#263B54',
    borderRadius: 10,
    overflow: 'hidden',
    marginBottom: 13,
  },

  progressFill: {
    height: '100%',
    backgroundColor: COLORS.blue,
    borderRadius: 10,
  },

  valveRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 15,
  },

  valveCard: {
    backgroundColor: COLORS.card,
    borderRadius: 13,
    padding: 15,
    alignItems: 'center',
  },

  cardTitle: {
    color: COLORS.muted,
    fontSize: 12,
    fontWeight: 'bold',
  },

  valveStatus: {
    fontSize: 23,
    fontWeight: 'bold',
    marginTop: 12,
    marginBottom: 5,
  },

  smallText: {
    color: COLORS.muted,
    fontSize: 12,
    marginTop: 5,
  },

  statusRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#263B54',
  },

  statusValue: {
    color: COLORS.white,
    fontWeight: 'bold',
    fontSize: 12,
  },

  actionButton: {
    padding: 15,
    borderRadius: 10,
    alignItems: 'center',
    marginBottom: 11,
  },

  buttonText: {
    color: COLORS.white,
    fontWeight: 'bold',
    fontSize: 12,
  },

  footer: {
    alignItems: 'center',
    marginTop: 20,
    padding: 20,
  },
});
