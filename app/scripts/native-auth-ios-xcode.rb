# B-GA-19 — add GoogleService-Info.plist (written by native-auth-ios.sh) to the App target's
# Copy Bundle Resources, so FirebaseApp.configure() finds it at the bundle root. Idempotent.
require "xcodeproj"

project_path = File.join(__dir__, "..", "ios", "App", "App.xcodeproj")
project = Xcodeproj::Project.open(project_path)
target = project.targets.find { |t| t.name == "App" } or abort("App target not found")
group = project.main_group.find_subpath("App", false) or abort("App group not found")

name = "GoogleService-Info.plist"
ref = group.files.find { |f| f.path == name } || group.new_reference(name)
unless target.resources_build_phase.files_references.include?(ref)
  target.resources_build_phase.add_file_reference(ref)
end
project.save
puts "native auth: #{name} is in the App target's resources"
