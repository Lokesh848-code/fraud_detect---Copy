"use client"

import * as React from "react"
import { Eye, EyeOff, KeyRound, Loader2, Sparkles, User } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { cn } from "@/lib/utils"

const GoogleIcon = (props: React.ImgHTMLAttributes<HTMLImageElement>) => (
  <img src="https://svgl.app/library/google.svg" alt="" {...props} />
)

const MicrosoftIcon = (props: React.ImgHTMLAttributes<HTMLImageElement>) => (
  <img src="https://svgl.app/library/microsoft.svg" alt="" {...props} />
)

const AppleIcon = (props: React.ImgHTMLAttributes<HTMLImageElement>) => (
  <img src="https://svgl.app/library/apple_dark.svg" alt="" {...props} />
)

interface AuthFormProps extends React.HTMLAttributes<HTMLDivElement> {
  loading?: boolean
  errorMsg?: string | null
  onEmailSubmit?: (data: { email: string; password?: string }) => void
  onSocialSignIn?: (provider: "google" | "microsoft" | "apple" | "sso") => void
  onEmailLink?: () => void
}

const AuthForm = React.forwardRef<HTMLDivElement, AuthFormProps>(
  (
    { className, loading, errorMsg, onEmailSubmit, onSocialSignIn, onEmailLink, ...props },
    ref
  ) => {
    const [showPassword, setShowPassword] = React.useState(false)

    const handleFormSubmit = (event: React.FormEvent<HTMLFormElement>) => {
      event.preventDefault()
      if (loading) return

      const formData = new FormData(event.currentTarget)
      const email = formData.get("email") as string
      const password = formData.get("password") as string
      onEmailSubmit?.({ email, password })
    }

    return (
      <Card
        ref={ref}
        className={cn(
          "mx-auto w-full max-w-md rounded-[28px] border-white/15 bg-black/58 text-white shadow-[0_24px_90px_rgba(0,0,0,0.72)] backdrop-blur-xl",
          className
        )}
        {...props}
      >
        <CardHeader className="text-left">
          <CardTitle className="text-2xl text-white">Sign in with username</CardTitle>
          <CardDescription className="text-white/58">
            Secure access for authorised risk analysts and compliance staff.
          </CardDescription>
        </CardHeader>

        <CardContent>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label className="text-xs text-white/48">Sign in with</Label>
              <div className="grid grid-cols-4 gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="border-white/12 bg-white/[0.04] text-white hover:bg-white/[0.08] hover:text-white"
                  onClick={() => onSocialSignIn?.("google")}
                >
                  <GoogleIcon className="size-4" />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="border-white/12 bg-white/[0.04] text-white hover:bg-white/[0.08] hover:text-white"
                  onClick={() => onSocialSignIn?.("microsoft")}
                >
                  <MicrosoftIcon className="size-4" />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="border-white/12 bg-white/[0.04] text-white hover:bg-white/[0.08] hover:text-white"
                  onClick={() => onSocialSignIn?.("apple")}
                >
                  <AppleIcon className="size-5" />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="border-white/12 bg-white/[0.04] text-white hover:bg-white/[0.08] hover:text-white"
                  onClick={() => onSocialSignIn?.("sso")}
                >
                  <KeyRound className="h-4 w-4" />
                  <span className="ml-1">SSO</span>
                </Button>
              </div>
            </div>

            <div className="relative">
              <div className="absolute inset-0 flex items-center">
                <span className="w-full border-t border-white/10" />
              </div>
              <div className="relative flex justify-center text-xs uppercase">
                <span className="bg-black px-2 text-white/40">or</span>
              </div>
            </div>

            <form onSubmit={handleFormSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="email" className="text-white/72">
                  Username
                </Label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/45" />
                  <Input
                    id="email"
                    name="email"
                    type="text"
                    placeholder=""
                    className="h-11 border-white/12 bg-[#111827]/88 pl-9 text-white placeholder:text-white/40 focus-visible:border-white/35"
                    required
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="password" className="text-white/72">
                    Password
                  </Label>
                  <a href="#" className="text-sm font-medium text-white/60 hover:text-white">
                    Forgot password?
                  </a>
                </div>
                <div className="relative">
                  <KeyRound className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/45" />
                  <Input
                    id="password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    className="h-11 border-white/12 bg-[#111827]/88 pl-9 pr-10 text-white focus-visible:border-white/35"
                    required
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="absolute right-1 top-1/2 h-8 w-8 -translate-y-1/2 text-white/50 hover:bg-white/10 hover:text-white"
                    onClick={() => setShowPassword((value) => !value)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </Button>
                </div>
              </div>

              {errorMsg && (
                <p role="alert" className="flex items-center gap-2 text-sm text-block">
                  <span className="h-1.5 w-1.5 rounded-full bg-block" />
                  {errorMsg}
                </p>
              )}

              <Button
                type="submit"
                disabled={loading}
                className="h-11 w-full bg-white text-black hover:bg-white/90"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Authenticating...
                  </>
                ) : (
                  "Sign In"
                )}
              </Button>
            </form>
          </div>
        </CardContent>

        <CardFooter className="flex-col items-start space-y-4">
          <Button
            type="button"
            variant="ghost"
            className="w-full text-white/55 hover:bg-white/10 hover:text-white"
            onClick={() => onEmailLink?.()}
          >
            <Sparkles className="mr-2 h-4 w-4" />
            Or email me a link
          </Button>
          <p className="w-full text-center text-xs text-white/42">
            By logging in, you agree to our{" "}
            <a href="#" className="underline hover:text-white">
              Terms of Service
            </a>{" "}
            &{" "}
            <a href="#" className="underline hover:text-white">
              Privacy Policy
            </a>
          </p>
        </CardFooter>
      </Card>
    )
  }
)
AuthForm.displayName = "AuthForm"

export { AuthForm }
