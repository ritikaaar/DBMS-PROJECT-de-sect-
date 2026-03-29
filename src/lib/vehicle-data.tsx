import { createContext, useContext, useState, ReactNode, useEffect, useCallback } from "react"

const API = "http://localhost:5000/api"

export interface Vehicle {
  id: string
  regNo: string
  ownerName: string
  ownerMobile: string
  fuelType: "Petrol" | "Diesel" | "CNG" | "EV"
  bsStage: "BS-IV" | "BS-VI"
  regDate: string
  vehicleClass: string
  engineNo: string
  chassisNo: string
  makerModel: string
}

export interface EmissionTest {
  id: string
  vehicleId: string
  stationId: string
  co2Level: number
  pmLevel: number
  testDate: string
  expiryDate: string
  result: "Pass" | "Fail"
  testedBy: string
}

export interface Compliance {
  id: string
  vehicleId: string
  pucExpiryDate: string
  isZteCompliant: boolean
  status: "Compliant" | "Non-Compliant" | "Expired"
}

export interface Penalty {
  id: string
  vehicleId: string
  violationType: string
  fineAmount: number
  paymentStatus: "Pending" | "Paid"
  issuedDate: string
  issuedBy: string
  location?: string
}

interface VehicleDataContextType {
  vehicles: Vehicle[]
  emissionTests: EmissionTest[]
  compliance: Compliance[]
  penalties: Penalty[]
  isLoading: boolean
  addVehicle: (vehicle: Omit<Vehicle, "id">) => Promise<void>
  addEmissionTest: (test: Omit<EmissionTest, "id">) => Promise<void>
  updateCompliance: (vehicleId: string, compliance: Partial<Compliance>) => Promise<void>
  addPenalty: (penalty: Omit<Penalty, "id">) => Promise<void>
  payPenalty: (penaltyId: string) => Promise<void>
  refreshAll: () => Promise<void>
  getVehicleByRegNo: (regNo: string) => Vehicle | undefined
  getVehicleTests: (vehicleId: string) => EmissionTest[]
  getVehicleCompliance: (vehicleId: string) => Compliance | undefined
  getVehiclePenalties: (vehicleId: string) => Penalty[]
}

const VehicleDataContext = createContext<VehicleDataContextType | undefined>(undefined)

export function VehicleDataProvider({ children }: { children: ReactNode }) {
  const [vehicles, setVehicles] = useState<Vehicle[]>([])
  const [emissionTests, setEmissionTests] = useState<EmissionTest[]>([])
  const [compliance, setCompliance] = useState<Compliance[]>([])
  const [penalties, setPenalties] = useState<Penalty[]>([])
  const [isLoading, setIsLoading] = useState(true)

  const refreshAll = useCallback(async () => {
    try {
      const [vRes, tRes, cRes, pRes] = await Promise.all([
        fetch(`${API}/vehicles`),
        fetch(`${API}/emission-tests`),
        fetch(`${API}/compliance`),
        fetch(`${API}/penalties`),
      ])
      const [v, t, c, p] = await Promise.all([vRes.json(), tRes.json(), cRes.json(), pRes.json()])
      setVehicles(Array.isArray(v) ? v : [])
      setEmissionTests(Array.isArray(t) ? t : [])
      setCompliance(Array.isArray(c) ? c : [])
      setPenalties(Array.isArray(p) ? p : [])
    } catch (err) {
      console.error("Failed to load data from server:", err)
    } finally {
      setIsLoading(false)
    }
  }, [])

  // Initial load + poll every 5 seconds so PUC officer sees new vehicles in real time
  useEffect(() => {
    refreshAll()
    const interval = setInterval(refreshAll, 5000)
    return () => clearInterval(interval)
  }, [refreshAll])

  const addVehicle = async (vehicle: Omit<Vehicle, "id">) => {
    const res = await fetch(`${API}/vehicles`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(vehicle),
    })
    if (!res.ok) {
      const err = await res.json()
      throw new Error(err.error || "Failed to add vehicle")
    }
    await refreshAll()
  }

  const addEmissionTest = async (test: Omit<EmissionTest, "id">) => {
    const res = await fetch(`${API}/emission-tests`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(test),
    })
    if (!res.ok) {
      const err = await res.json()
      throw new Error(err.error || "Failed to add emission test")
    }
    await refreshAll()
  }

  const updateCompliance = async (vehicleId: string, updates: Partial<Compliance>) => {
    const res = await fetch(`${API}/compliance/${vehicleId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(updates),
    })
    if (!res.ok) {
      const err = await res.json()
      throw new Error(err.error || "Failed to update compliance")
    }
    await refreshAll()
  }

  const addPenalty = async (penalty: Omit<Penalty, "id">) => {
    const res = await fetch(`${API}/penalties`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(penalty),
    })
    if (!res.ok) {
      const err = await res.json()
      throw new Error(err.error || "Failed to add penalty")
    }
    await refreshAll()
  }

  const payPenalty = async (penaltyId: string) => {
    const res = await fetch(`${API}/penalties/${penaltyId}/pay`, { method: "PUT" })
    if (!res.ok) {
      const err = await res.json()
      throw new Error(err.error || "Failed to pay penalty")
    }
    await refreshAll()
  }

  const getVehicleByRegNo = (regNo: string) =>
    vehicles.find((v) => v.regNo.toLowerCase() === regNo.toLowerCase())

  const getVehicleTests = (vehicleId: string) =>
    emissionTests.filter((t) => t.vehicleId === vehicleId)

  const getVehicleCompliance = (vehicleId: string) =>
    compliance.find((c) => c.vehicleId === vehicleId)

  const getVehiclePenalties = (vehicleId: string) =>
    penalties.filter((p) => p.vehicleId === vehicleId)

  return (
    <VehicleDataContext.Provider
      value={{
        vehicles,
        emissionTests,
        compliance,
        penalties,
        isLoading,
        addVehicle,
        addEmissionTest,
        updateCompliance,
        addPenalty,
        payPenalty,
        refreshAll,
        getVehicleByRegNo,
        getVehicleTests,
        getVehicleCompliance,
        getVehiclePenalties,
      }}
    >
      {children}
    </VehicleDataContext.Provider>
  )
}

export function useVehicleData() {
  const context = useContext(VehicleDataContext)
  if (context === undefined) {
    throw new Error("useVehicleData must be used within a VehicleDataProvider")
  }
  return context
}
