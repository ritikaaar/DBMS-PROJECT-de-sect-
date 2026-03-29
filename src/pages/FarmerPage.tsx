import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { toast } from "sonner"
import { UserPlus, Users, Database } from "lucide-react"

interface Farmer {
  farmerid: number
  nic: string
  name: string
  age: number
  experince: number
  mobils: string
  ownerid: number
}

export default function FarmerPage() {
  const [farmers, setFarmers] = useState<Farmer[]>([])
  const [loading, setLoading] = useState(true)
  const [formData, setFormData] = useState({
    nic: "",
    password: "",
    name: "",
    age: "",
    experince: "",
    mobils: "",
    ownerid: ""
  })

  const fetchFarmers = async () => {
    try {
      const response = await fetch("http://localhost:5000/api/farmers")
      const data = await response.json()
      setFarmers(data)
    } catch (error) {
      console.error("Error fetching farmers:", error)
      toast.error("Failed to fetch farmers from database")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchFarmers()
  }, [])

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target
    setFormData(prev => ({ ...prev, [name]: value }))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      const response = await fetch("http://localhost:5000/api/farmers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...formData,
          age: parseInt(formData.age),
          experince: parseInt(formData.experince),
          ownerid: parseInt(formData.ownerid)
        })
      })

      if (response.ok) {
        toast.success("Farmer added to SQL table successfully!")
        setFormData({
          nic: "",
          password: "",
          name: "",
          age: "",
          experince: "",
          mobils: "",
          ownerid: ""
        })
        fetchFarmers()
      } else {
        toast.error("Failed to add farmer")
      }
    } catch (error) {
      console.error("Error adding farmer:", error)
      toast.error("Error connecting to backend")
    }
  }

  return (
    <div className="container mx-auto py-8 px-4 space-y-8">
      <div className="flex items-center gap-4 mb-6">
        <Database className="h-8 w-8 text-primary" />
        <div>
          <h1 className="text-3xl font-bold">SQL Database Management</h1>
          <p className="text-muted-foreground">Manage your Farmer records in the SQL table</p>
        </div>
      </div>

      <div className="grid lg:grid-cols-3 gap-8">
        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <UserPlus className="h-5 w-5" />
              Add New Farmer
            </CardTitle>
            <CardDescription>Enter farmer details to save to the database</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="name">Full Name</Label>
                <Input id="name" name="name" value={formData.name} onChange={handleInputChange} required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="nic">NIC Number</Label>
                <Input id="nic" name="nic" value={formData.nic} onChange={handleInputChange} required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="password">Password</Label>
                <Input id="password" name="password" type="password" value={formData.password} onChange={handleInputChange} required />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="age">Age</Label>
                  <Input id="age" name="age" type="number" value={formData.age} onChange={handleInputChange} required />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="experince">Experience (Years)</Label>
                  <Input id="experince" name="experince" type="number" value={formData.experince} onChange={handleInputChange} required />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="mobils">Mobile Number</Label>
                <Input id="mobils" name="mobils" value={formData.mobils} onChange={handleInputChange} required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="ownerid">Owner ID</Label>
                <Input id="ownerid" name="ownerid" type="number" value={formData.ownerid} onChange={handleInputChange} required />
              </div>
              <Button type="submit" className="w-full">Save to SQL Table</Button>
            </form>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Users className="h-5 w-5" />
              Farmer List (from SQL)
            </CardTitle>
            <CardDescription>Live data fetched from the `farmer` table</CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="text-center py-8">Loading data from database...</div>
            ) : farmers.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">No records found in the database.</div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>ID</TableHead>
                    <TableHead>Name</TableHead>
                    <TableHead>NIC</TableHead>
                    <TableHead>Age</TableHead>
                    <TableHead>Experience</TableHead>
                    <TableHead>Mobile</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {farmers.map((farmer) => (
                    <TableRow key={farmer.farmerid}>
                      <TableCell className="font-medium">{farmer.farmerid}</TableCell>
                      <TableCell>{farmer.name}</TableCell>
                      <TableCell className="font-mono text-xs">{farmer.nic}</TableCell>
                      <TableCell>{farmer.age}</TableCell>
                      <TableCell>{farmer.experince} yrs</TableCell>
                      <TableCell>{farmer.mobils}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
